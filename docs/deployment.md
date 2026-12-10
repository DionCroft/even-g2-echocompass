# Deployment

EchoCompass is standalone. It has no backend, API, account, subscription, or runtime network dependency. LAN access below is only for loading a development build into the phone/Even environment.

## One-Time Tooling

```powershell
npm install -g @evenrealities/evenhub-cli @evenrealities/evenhub-simulator
```

## Local Browser

```powershell
cd 02-echo-compass\app
npm install
npm run dev:local
```

Development mode exposes simulated input and browser microphone controls. Browser mic permission is a browser-only development feature.

## Simulator

Use two terminals from `02-echo-compass/app`:

```powershell
npm run dev
```

```powershell
npx evenhub-simulator http://localhost:5173
```

## Real G2 QR Sideload

```powershell
cd 02-echo-compass\app
npm run dev
evenhub qr --url "http://YOUR-LAPTOP-LAN-IP:5173"
```

- Use the laptop LAN address, not `localhost`.
- Phone and laptop must be on the same network.
- Windows Firewall must permit inbound TCP port `5173`.
- Client-isolated office or guest Wi-Fi can block the connection.
- A phone hotspot can be simpler.
- QR sideload verifies a live development path; it is not proof of packaged, locked-phone, or resume behavior.

## Verify And Pack

```powershell
cd 02-echo-compass\app
npm run verify
npm run pack
```

The package script explicitly includes `dist/` despite its Git ignore rule, so do not replace it with a bare `evenhub pack` command.

Expected package:

```text
release/echocompass-0.3.3.ehpk
```

Optional CLI package check:

```powershell
npm run pack:check
```

## Private Build

1. Upload `release/echocompass-0.3.3.ehpk` to the Even Hub developer portal as a private build.
2. Install it through the Even Realities phone app.
3. Confirm the package launches, requests only G2 microphone access, and creates the image above the event-capturing text surface.
4. Verify the first image arrives only after startup succeeds and that text remains usable if image transport is unavailable.
5. Run the hardware plan. Do not mark validation complete merely because the startup page appears.

## Beta Self-Test

1. Create a self-test Beta group and install the packaged build from the phone app.
2. Launch EchoCompass and reach Ready.
3. Lock the phone for five minutes while the app remains open.
4. Unlock and return to EchoCompass.
5. Confirm a visible Resuming state, microphone restart, room recalibration, and Ready state.
6. Confirm no interrupted scan resumes halfway through.
7. Run a fresh scan and verify controls remain responsive.
8. Double press and confirm the Even system exit dialog.
9. Exit, then launch a first-party app such as Conversate or Navigate.
10. Check that no boot-time console error or stuck microphone remains.
