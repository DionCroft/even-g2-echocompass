import "./styles/app.css";
import { AudioService } from "./audio/audio-service";
import { BrowserMicDev } from "./audio/browser-mic-dev";
import type { SoundProfile } from "./audio/filter-profiles";
import { SimulatedMic, type SimulatedMicSettings } from "./audio/simulated-mic";
import { CompassEngine } from "./compass/compass-engine";
import type { SensitivityMode } from "./compass/compass-state";
import { renderCompassDisplay } from "./even/display";
import { createEvenClient } from "./even/even-client";
import { bindEvenInputEvents } from "./even/input-events";
import { CalibrationSession } from "./imu/calibration-session";
import type { CalibrationEvaluation } from "./imu/calibration-quality";
import { ImuService } from "./imu/imu-service";
import { createSimulatedMotion, type SimulatedMotionPreset } from "./imu/simulated-motion";
import { AppLifecycle } from "./lifecycle/app-lifecycle";
import {
  defaultPreferences,
  loadPreferences,
  resetPreferences,
  savePreferences,
  type EchoCompassPreferences
} from "./state/preferences";
import { createCompanionUi } from "./ui/companion-ui";
import { selectDirectionScene } from "./visual/direction-scene-selection";

const UI_TICK_MS = 100;

function startEchoCompassApp(): void {
  const root = document.querySelector<HTMLDivElement>("#app");
  if (!root) {
    console.warn("EchoCompass could not find #app.");
    return;
  }

  let preferences = loadPreferences();
  const evenClient = createEvenClient();
  const engine = new CompassEngine(preferences);
  const calibrationSession = new CalibrationSession();
  let handledCalibrationEvaluation: CalibrationEvaluation | null = null;
  let lastInput = "None";
  let exiting = false;

  const audioService = new AudioService({
    evenClient,
    onAnalysis(analysis) {
      engine.processAudioAnalysis(analysis);
      render();
    },
    onStatus(message) {
      engine.setStatusMessage(message);
      companionUi.setMessage(message);
    }
  });
  audioService.setProfile(preferences.profile);

  const simulatedMic = new SimulatedMic({
    onPcmChunk(chunk) {
      audioService.processPcmChunk(chunk);
    }
  });
  const browserMic = new BrowserMicDev({
    onPcmChunk(chunk) {
      audioService.processPcmChunk(chunk);
    }
  });
  const imuService = new ImuService({
    evenClient,
    onReading(reading) {
      calibrationSession.addSample(reading);
      engine.updateImu(reading);
      render();
    },
    onStatus(message) {
      engine.setStatusMessage(message);
      companionUi.setMessage(message);
    }
  });
  imuService.setCalibration(preferences.calibration);

  const showDevTools = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEV_TOOLS === "true";
  const companionUi = createCompanionUi(root, {
    onStartSimulatedMic: startSimulatedMic,
    onStopSimulatedMic: stopSimulatedMic,
    onStartBrowserMic: startBrowserMic,
    onStopBrowserMic: stopBrowserMic,
    onScanAction: scanAction,
    onResetScan: resetScan,
    onSetProfile: setProfile,
    onSetSensitivity: setSensitivity,
    onStartCalibration: startCalibration,
    onCancelCalibration: cancelCalibration,
    onResetCalibration: clearCalibration,
    onExportCalibration: exportCalibration,
    onRunMotionDiagnostic: runMotionDiagnostic
  }, { showDevTools });

  const unbindInput = bindEvenInputEvents(evenClient, {
    onSinglePress() {
      recordInput("Single press: scan action");
      scanAction();
    },
    onNextProfile() {
      recordInput("Swipe up: next profile");
      setProfile(engine.cycleProfile(1));
    },
    onNextSensitivity() {
      recordInput("Swipe down: next sensitivity");
      setSensitivity(engine.cycleSensitivity(1));
    },
    onExit() {
      recordInput("Double press: system exit");
      return requestSystemExit();
    },
    onDiagnostic(event) {
      lastInput = `${event.action} (${event.source})`;
    }
  });

  const lifecycle = new AppLifecycle({
    onSuspend: suspendApp,
    onResume: resumeApp,
    onUnload: stopSources
  });
  lifecycle.attach();

  const uiTimer = setInterval(() => {
    engine.tick();
    applyCompletedCalibration();
    render();
  }, UI_TICK_MS);

  render();
  void initializeRuntime();

  async function initializeRuntime(): Promise<void> {
    const result = await evenClient.initialize();
    engine.setBridgeAvailable(result.bridgeAvailable);
    engine.setMode(result.bridgeAvailable ? "g2" : "browser");
    engine.setStatusMessage(result.message);
    companionUi.setMessage(result.message);

    if (result.bridgeAvailable) {
      await startG2Services();
    } else {
      engine.setMicrophoneStatus("Idle", "none");
      engine.setImuStatus("Timed sweep");
    }
    render();
  }

  async function startG2Services(): Promise<void> {
    engine.beginMicrophoneStartup();
    render();
    const audioResult = await audioService.startG2Microphone();
    if (audioResult.source === "g2-microphone") {
      engine.microphoneStarted("g2-microphone", "Listening");
    } else {
      engine.microphoneUnavailable(audioResult.message);
    }
    const imuStarted = await imuService.start();
    engine.setImuStatus(imuStarted ? "Available" : "Timed sweep");
  }

  function scanAction(): void {
    engine.handleSinglePress();
    render();
  }

  function resetScan(): void {
    engine.resetScan();
    render();
  }

  function setProfile(profile: SoundProfile): void {
    if (engine.getState().profile !== profile) {
      engine.setProfile(profile);
    }
    audioService.setProfile(profile);
    persist({ profile });
    render();
  }

  function setSensitivity(sensitivity: SensitivityMode): void {
    if (engine.getState().sensitivity !== sensitivity) {
      engine.setSensitivity(sensitivity);
    }
    persist({ sensitivity });
    render();
  }

  async function startSimulatedMic(settings: SimulatedMicSettings): Promise<void> {
    browserMic.stop();
    await audioService.stop();
    audioService.resetAnalysis();
    audioService.startLocalInput("simulator");
    engine.setMode("simulator");
    engine.microphoneStarted("simulator", "Simulated");
    simulatedMic.start(settings);
    companionUi.setMessage("Simulated mic running; calibrating room level.");
    render();
  }

  async function stopSimulatedMic(): Promise<void> {
    simulatedMic.stop();
    if (audioService.currentSource === "simulator") {
      await audioService.stop();
      engine.setMicrophoneStatus("Idle", "none");
    }
    companionUi.setMessage("Simulated mic stopped.");
    render();
  }

  async function startBrowserMic(): Promise<void> {
    simulatedMic.stop();
    await audioService.stop();
    audioService.resetAnalysis();
    const result = await browserMic.start();
    if (!result.started) {
      engine.setMicrophoneStatus("Unavailable", "unavailable");
      companionUi.setMessage(result.message);
      render();
      return;
    }
    audioService.startLocalInput("browser-microphone");
    engine.setMode("browser");
    engine.microphoneStarted("browser-microphone", "Browser dev");
    companionUi.setMessage(`${result.message}; calibrating room level.`);
    render();
  }

  async function stopBrowserMic(): Promise<void> {
    browserMic.stop();
    if (audioService.currentSource === "browser-microphone") {
      await audioService.stop();
      engine.setMicrophoneStatus("Idle", "none");
    }
    companionUi.setMessage("Browser mic stopped.");
    render();
  }

  function startCalibration(): void {
    calibrationSession.start();
    handledCalibrationEvaluation = null;
    companionUi.setMessage("IMU calibration started. Follow the staged instructions.");
    render();
  }

  function cancelCalibration(): void {
    calibrationSession.cancel();
    handledCalibrationEvaluation = null;
    companionUi.setMessage("IMU calibration cancelled; timed sweep remains active.");
    render();
  }

  function clearCalibration(): void {
    calibrationSession.cancel();
    handledCalibrationEvaluation = null;
    imuService.setCalibration(null);
    engine.setCalibration(null);
    resetPreferences();
    preferences = { ...defaultPreferences, profile: engine.getState().profile, sensitivity: engine.getState().sensitivity };
    savePreferences(preferences);
    companionUi.setMessage("Saved IMU calibration cleared; timed sweep active.");
    render();
  }

  function applyCompletedCalibration(): void {
    const status = calibrationSession.tick();
    const evaluation = status.evaluation;
    if (!evaluation || evaluation === handledCalibrationEvaluation) {
      return;
    }
    handledCalibrationEvaluation = evaluation;
    if (evaluation.accepted && evaluation.calibration) {
      imuService.setCalibration(evaluation.calibration);
      engine.setCalibration(evaluation.calibration);
      persist({ calibration: evaluation.calibration });
    }
    companionUi.setMessage(evaluation.message);
  }

  function exportCalibration(format: "json" | "csv"): void {
    const content = format === "json" ? calibrationSession.toJson() : calibrationSession.toCsv();
    downloadText(`echocompass-imu-session.${format}`, content, format === "json" ? "application/json" : "text/csv");
  }

  function runMotionDiagnostic(preset: SimulatedMotionPreset): void {
    imuService.resetMotion();
    const startTime = Date.now();
    for (const sample of createSimulatedMotion(preset, startTime)) {
      if (sample) {
        imuService.processRaw(sample, sample.timestamp);
      } else {
        imuService.processRaw({ x: Number.NaN, y: 0, z: 0 }, startTime);
      }
    }
    companionUi.setMessage(`Motion diagnostic complete: ${preset.replace(/-/g, " ")}.`);
    render();
  }

  async function suspendApp(): Promise<void> {
    if (exiting) {
      return;
    }
    engine.suspend();
    render();
    await stopSources();
  }

  async function resumeApp(): Promise<void> {
    if (exiting) {
      return;
    }
    engine.beginResume();
    render();
    const result = await evenClient.initialize();
    engine.setBridgeAvailable(result.bridgeAvailable);
    if (result.bridgeAvailable) {
      engine.setMode("g2");
      await startG2Services();
    } else {
      engine.setMode("browser");
      engine.setMicrophoneStatus("Idle", "none");
      engine.setImuStatus("Timed sweep");
      engine.completeResume();
    }
    render();
  }

  async function stopSources(): Promise<void> {
    simulatedMic.stop();
    browserMic.stop();
    await audioService.stop();
    await imuService.stop();
  }

  async function requestSystemExit(): Promise<void> {
    if (exiting) {
      return;
    }
    exiting = true;
    engine.requestExit();
    render();
    await stopSources();
    clearInterval(uiTimer);
    lifecycle.dispose();
    unbindInput();
    await evenClient.shutdown();
  }

  function persist(changes: Partial<EchoCompassPreferences>): void {
    preferences = { ...preferences, ...changes, version: 1 };
    savePreferences(preferences);
  }

  function recordInput(message: string): void {
    lastInput = message;
    render();
  }

  function render(): void {
    const state = engine.getState();
    companionUi.update(state, {
      calibration: calibrationSession.status(),
      lastInput
    });
    evenClient.sendDisplayText(renderCompassDisplay(state));
    evenClient.sendDisplayVisual(selectDirectionScene(state));
  }
}

function downloadText(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

startEchoCompassApp();
