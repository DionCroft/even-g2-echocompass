export function renderCompassShell(showDevTools: boolean): string {
  return `
    <main class="app-shell">
      <header class="top-strip">
        <div>
          <p class="eyebrow">EchoCompass 0.3.3</p>
          <h1>Approximate acoustic scanner</h1>
        </div>
        <span class="mode-badge" data-field="mode">browser</span>
      </header>

      <section class="dashboard-grid" aria-label="EchoCompass diagnostics">
        <article class="panel live-panel">
          <div class="panel-header"><h2>Live signal</h2><span data-field="phase">booting</span></div>
          <div class="level-readout"><strong data-field="relative-level">0</strong><span>% above room</span></div>
          <div class="level-track" aria-hidden="true"><div data-field="level-bar"></div></div>
          <dl class="metrics">
            <div><dt>Profile level</dt><dd data-field="profile-dbfs">-120 dBFS</dd></div>
            <div><dt>Room floor</dt><dd data-field="noise-floor">-72 dBFS</dd></div>
            <div><dt>Above floor</dt><dd data-field="above-floor">0 dB</dd></div>
            <div><dt>Peak</dt><dd data-field="peak">-- Hz</dd></div>
            <div><dt>Clip</dt><dd data-field="clip">No</dd></div>
          </dl>
        </article>

        <article class="panel status-panel">
          <div class="panel-header"><h2>Hardware</h2><span data-field="input-source">none</span></div>
          <dl class="metrics">
            <div><dt>Bridge</dt><dd data-field="bridge">Unavailable</dd></div>
            <div><dt>Microphone</dt><dd data-field="microphone">Idle</dd></div>
            <div><dt>IMU</dt><dd data-field="imu">Unavailable</dd></div>
            <div><dt>Motion</dt><dd data-field="motion">Not measured</dd></div>
            <div><dt>Last input</dt><dd data-field="last-input">None</dd></div>
          </dl>
          <p class="status-message" data-field="status-message">Starting EchoCompass.</p>
        </article>

        <article class="panel scan-panel">
          <div class="panel-header"><h2>Head sweep</h2><span data-field="scan-method">timed-sweep</span></div>
          <div class="scan-progress" aria-hidden="true"><div data-field="scan-progress"></div></div>
          <dl class="metrics">
            <div><dt>Profile</dt><dd data-field="profile">All</dd></div>
            <div><dt>Sensitivity</dt><dd data-field="sensitivity">Normal</dd></div>
            <div><dt>Progress</dt><dd data-field="progress-label">0%</dd></div>
            <div><dt>Samples</dt><dd data-field="samples">0 valid</dd></div>
            <div><dt>Scan raw axis</dt><dd data-field="scan-imu-axis">--</dd></div>
            <div><dt>Raw position / delta</dt><dd data-field="scan-imu-position">-- / --</dd></div>
            <div><dt>Sweep progress / delta</dt><dd data-field="scan-progress-delta">-- / --</dd></div>
            <div><dt>Sound above floor / delta</dt><dd data-field="scan-sound-delta">-- / --</dd></div>
            <div><dt>Sound trend</dt><dd data-field="scan-sound-trend">Unknown</dd></div>
            <div><dt>Motion-linked samples</dt><dd data-field="scan-motion-samples">0</dd></div>
            <div><dt>Stationary samples</dt><dd data-field="scan-stationary-samples">0</dd></div>
            <div><dt>Direction</dt><dd data-field="direction">Scan needed</dd></div>
            <div><dt>Confidence</dt><dd data-field="confidence">--</dd></div>
            <div><dt>Quality</dt><dd data-field="quality">--</dd></div>
          </dl>
        </article>

        <article class="panel visual-panel">
          <div class="panel-header"><h2>G2 relative radar</h2><span data-field="visual-scene">starting</span></div>
          <canvas
            class="direction-preview"
            data-field="visual-preview"
            width="240"
            height="120"
            aria-label="Exact procedural relative-radar image sent to the G2 direction container"
          ></canvas>
          <div class="sweep-bins" aria-label="Nine scan-bin relative levels">
            <span data-bin="0"></span><span data-bin="1"></span><span data-bin="2"></span>
            <span data-bin="3"></span><span data-bin="4"></span><span data-bin="5"></span>
            <span data-bin="6"></span><span data-bin="7"></span><span data-bin="8"></span>
          </div>
          <dl class="metrics visual-metrics">
            <div><dt>Orientation</dt><dd data-field="orientation-progress">0%</dd></div>
            <div><dt>Hold</dt><dd data-field="hold-progress">0%</dd></div>
            <div><dt>Movement seen</dt><dd data-field="movement-ack">No</dd></div>
            <div><dt>Left reached</dt><dd data-field="left-reached">No</dd></div>
            <div><dt>Reversal seen</dt><dd data-field="reverse-movement">No</dd></div>
            <div><dt>Wrong way</dt><dd data-field="wrong-way">No</dd></div>
            <div><dt>Temporary raw axis</dt><dd data-field="temporary-axis">--</dd></div>
            <div><dt>Axis quality</dt><dd data-field="temporary-axis-quality">unknown</dd></div>
            <div><dt>Current scan sector</dt><dd data-field="current-bin">1</dd></div>
            <div><dt>Strongest scan sector</dt><dd data-field="strongest-bin">--</dd></div>
          </dl>
        </article>

        <article class="panel preview-panel">
          <div class="panel-header"><h2>Exact G2 text</h2><span>576 x 288</span></div>
          <pre class="g2-preview" data-field="g2-preview">EchoCompass\nStarting...</pre>
        </article>
      </section>

      <p class="privacy-line">Local processing only. Relative level is not calibrated SPL. Approximate results; not for emergencies.</p>

      <section class="panel calibration-panel${showDevTools ? "" : " is-hidden"}">
        <div class="panel-header"><h2>IMU calibration</h2><span data-field="calibration-stage">Not started</span></div>
        <div class="scan-progress" aria-hidden="true"><div data-field="calibration-progress"></div></div>
        <p class="status-message" data-field="calibration-message">Timed sweep works without calibration.</p>
        <dl class="metrics calibration-metrics">
          <div><dt>Stored calibration</dt><dd data-field="calibration-stored">No</dd></div>
          <div><dt>Samples</dt><dd data-field="calibration-samples">0</dd></div>
          <div><dt>Quality</dt><dd data-field="calibration-quality">--</dd></div>
        </dl>
      </section>

      <section class="dev-panel${showDevTools ? "" : " is-hidden"}" data-dev-tools>
        <div class="panel-header"><h2>Development lab</h2><span>local only</span></div>
        <dl class="metrics calibration-metrics" aria-label="Raw IMU diagnostics">
          <div><dt>Raw X</dt><dd data-field="imu-raw-x">--</dd></div>
          <div><dt>Raw Y</dt><dd data-field="imu-raw-y">--</dd></div>
          <div><dt>Raw Z</dt><dd data-field="imu-raw-z">--</dd></div>
          <div><dt>Sample rate</dt><dd data-field="imu-sample-rate">--</dd></div>
          <div><dt>Candidate axis</dt><dd data-field="calibration-axis">--</dd></div>
        </dl>
        <section class="guided-lab" aria-label="Guided Sweep Lab">
          <div class="panel-header"><h3>Guided Sweep Lab</h3><span>visual scenarios</span></div>
          <p>Preview deterministic G2 scenes without changing scan results.</p>
          <div class="button-row guided-scenes">
            <button type="button" data-guided-scene="turn-left" data-guided-variant="no-movement">Turn left / no movement</button>
            <button type="button" data-guided-scene="movement-detected" data-guided-variant="partial">Partial progress</button>
            <button type="button" data-guided-scene="movement-detected" data-guided-variant="smooth">Smooth movement</button>
            <button type="button" data-guided-scene="wrong-way" data-guided-variant="jerky">Jerky movement</button>
            <button type="button" data-guided-scene="left-reached">Left reached</button>
            <button type="button" data-guided-scene="hold-left">Hold left</button>
            <button type="button" data-guided-scene="sweep-right">Sweep right</button>
            <button type="button" data-guided-scene="wrong-way">Wrong way</button>
            <button type="button" data-guided-scene="sweep-right" data-guided-variant="timed">Timed fallback</button>
            <button type="button" data-guided-scene="result">Complete</button>
            <button type="button" data-guided-scene="no-clear-direction">No clear direction</button>
            <button type="button" data-action="follow-live-visual">Follow live state</button>
          </div>
          <div class="lab-options">
            <label><input type="checkbox" data-control="pause-visuals"> Pause visual preview</label>
            <label>Result direction
              <select data-control="result-direction">
                <option>Far left</option><option>Left</option><option>Slight left</option>
                <option selected>Centre</option><option>Slight right</option><option>Right</option><option>Far right</option>
              </select>
            </label>
            <label>Confidence
              <select data-control="result-confidence"><option>Low</option><option selected>Medium</option><option>High</option></select>
            </label>
            <button type="button" data-action="preview-result">Preview result</button>
          </div>
        </section>
        <div class="control-grid" data-controls>
          <label>Signal scenario
            <select data-control="preset">
              <option value="quiet-room">Quiet room</option>
              <option value="constant-200-hz">Constant 200 Hz</option>
              <option value="constant-1-khz" selected>Constant 1 kHz</option>
              <option value="high-3-khz-beep">Steady 3 kHz beep</option>
              <option value="intermittent-beep">Intermittent beep</option>
              <option value="loudest-left">Loudest left</option>
              <option value="loudest-centre">Loudest centre</option>
              <option value="loudest-right">Loudest right</option>
              <option value="broad-uniform">Broad uniform sound</option>
              <option value="weak-ambiguous">Weak ambiguous sound</option>
              <option value="clipped">Clipped input</option>
              <option value="moving-left-to-right">Moving left to right</option>
              <option value="moving-right-to-left">Moving right to left</option>
            </select>
          </label>
          <label>Simulated level <input data-control="level" type="range" min="0" max="100" value="55"></label>
          <label>Custom frequency <input data-control="frequency" type="number" min="40" max="7000" step="10" value="1000"></label>
          <div class="button-row">
            <button type="button" data-action="start-sim">Start simulated mic</button>
            <button type="button" data-action="stop-sim">Stop simulated mic</button>
            <button type="button" data-action="start-browser">Start browser mic</button>
            <button type="button" data-action="stop-browser">Stop browser mic</button>
          </div>
          <div class="button-row">
            <button type="button" data-action="scan">Scan action</button>
            <button type="button" data-action="reset-scan">Reset scan</button>
          </div>
          <div class="segmented-control" role="group" aria-label="Sound profile">
            <button type="button" data-profile="All">All</button>
            <button type="button" data-profile="Hum">Hum</button>
            <button type="button" data-profile="Mid">Mid</button>
            <button type="button" data-profile="Beep">Beep</button>
          </div>
          <div class="segmented-control" role="group" aria-label="Sensitivity">
            <button type="button" data-sensitivity="Low">Low</button>
            <button type="button" data-sensitivity="Normal">Normal</button>
            <button type="button" data-sensitivity="High">High</button>
          </div>
          <div class="button-row">
            <button type="button" data-action="start-calibration">Start IMU calibration</button>
            <button type="button" data-action="cancel-calibration">Cancel</button>
            <button type="button" data-action="reset-calibration">Clear saved calibration</button>
            <button type="button" data-action="export-json">Export JSON</button>
            <button type="button" data-action="export-csv">Export CSV</button>
          </div>
          <label>Motion diagnostic
            <select data-control="motion-preset">
              <option value="no-movement">No movement</option>
              <option value="smooth-sweep">Smooth sweep</option>
              <option value="fast-sweep">Fast sweep</option>
              <option value="jerky-sweep">Jerky sweep</option>
              <option value="incomplete-sweep">Incomplete sweep</option>
              <option value="invalid-data">Invalid data</option>
            </select>
          </label>
          <button type="button" data-action="run-motion">Run motion diagnostic</button>
        </div>
      </section>
    </main>
  `;
}
