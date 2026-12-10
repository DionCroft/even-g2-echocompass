import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = readJson("package.json");
const manifest = readJson("app.json");
const expectedVersion = "0.3.3";
const expectedReleaseName = `echocompass-${expectedVersion}.ehpk`;
const failures = [];

check(packageJson.version === expectedVersion, "package.json version must be 0.3.3");
check(manifest.version === expectedVersion, "app.json version must be 0.3.3");
check(packageJson.version === manifest.version, "package and manifest versions must match");
check(manifest.package_id === "com.dionmiroy.echocompass", "package_id must remain com.dionmiroy.echocompass");
check(manifest.name === "EchoCompass", "manifest name must be EchoCompass");
check(!manifest.name.includes("Even"), "manifest name must not contain Even");
check(manifest.edition === "202601", "manifest edition must be 202601");
check(typeof manifest.min_app_version === "string" && manifest.min_app_version.length > 0, "min_app_version is required");
check(manifest.entrypoint === "index.html", "entrypoint must be index.html");

const sdkVersion = packageJson.dependencies?.["@evenrealities/even_hub_sdk"];
check(sdkVersion === "0.0.11", "Even Hub SDK must be pinned exactly to 0.0.11");
check(manifest.min_sdk_version === sdkVersion, "manifest min_sdk_version must match the pinned SDK");

check(Array.isArray(manifest.permissions), "manifest permissions must be an array");
const permissions = Array.isArray(manifest.permissions) ? manifest.permissions : [];
check(permissions.length === 1, "manifest must request exactly one permission");
check(
  permissions.length === 1 &&
    typeof permissions[0] === "object" &&
    permissions[0]?.name === "g2-microphone" &&
    typeof permissions[0]?.desc === "string" &&
    permissions[0].desc.trim().length > 0,
  "the only permission must be object-style g2-microphone with a description"
);

for (const forbidden of ["network", "location", "phone-microphone", "camera", "album"]) {
  check(!permissions.some((permission) => permission?.name === forbidden), `forbidden permission present: ${forbidden}`);
}

const distRoot = resolve(root, "dist");
check(existsSync(resolve(distRoot, "index.html")), "dist/index.html is missing; run npm run build");
const distFiles = existsSync(distRoot) ? listFiles(distRoot) : [];
check(distFiles.some((file) => file.includes(`${resolve(distRoot, "assets")}`)), "production assets are missing");
check(!distFiles.some((file) => file.endsWith(".map")), "source maps must not ship");

const packScript = packageJson.scripts?.pack ?? "";
const packCheckScript = packageJson.scripts?.["pack:check"] ?? "";
check(packScript.includes(expectedReleaseName), `pack script must create ${expectedReleaseName}`);
check(packCheckScript.includes(expectedReleaseName), `pack:check script must create ${expectedReleaseName}`);

const distText = distFiles
  .filter((file) => /\.(?:html|js|css|json|txt)$/i.test(file))
  .map((file) => readFileSync(file, "utf8"))
  .join("\n");

for (const marker of [
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "PRIVATE_BACKEND",
  "VITE_API_KEY",
  "ws://",
  "wss://",
  "localhost"
]) {
  check(!distText.includes(marker), `production output contains forbidden marker: ${marker}`);
}

const appSourceText = listFiles(resolve(root, "src"))
  .filter((file) => /\.(?:ts|css|html)$/i.test(file))
  .map((file) => readFileSync(file, "utf8"))
  .join("\n");
check(!appSourceText.includes("fetch("), "application source must not introduce direct network fetches");

const layoutSource = readFileSync(resolve(root, "src", "even", "g2-layout.ts"), "utf8");
const clientSource = readFileSync(resolve(root, "src", "even", "even-client.ts"), "utf8");
check(layoutSource.includes("containerTotalNum: 2"), "startup page must declare two containers");
check(layoutSource.includes("isEventCapture: 1"), "text container must capture input events");
check(clientSource.includes("updateImageRawData"), "production client must use SDK raw image updates");
check(clientSource.includes("VISUAL_UPDATE_INTERVAL_MS"), "image updates must use the visual throttle policy");

const source = readFileSync(resolve(root, "src", "main.ts"), "utf8");
const envExample = readFileSync(resolve(root, ".env.example"), "utf8");
check(envExample.includes("VITE_SHOW_DEV_TOOLS=false"), "development tools must default to disabled");
check(
  source.includes('import.meta.env.DEV || import.meta.env.VITE_SHOW_DEV_TOOLS === "true"'),
  "development controls must be gated by DEV or VITE_SHOW_DEV_TOOLS=true"
);
const browserMicStartCallSites = source.match(/\bstartBrowserMic\s*\(/g) ?? [];
check(
  source.includes("onStartBrowserMic: startBrowserMic") &&
    source.includes("async function startBrowserMic()") &&
    browserMicStartCallSites.length === 1,
  "browser microphone must start only through its explicit development control"
);

if (failures.length > 0) {
  console.error("EchoCompass release check failed:");
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log(`EchoCompass ${expectedVersion} release check passed (${distFiles.length} dist files).`);

function readJson(relativePath) {
  return JSON.parse(readFileSync(resolve(root, relativePath), "utf8"));
}

function check(condition, message) {
  if (!condition) {
    failures.push(message);
  }
}

function listFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    const fullPath = resolve(directory, entry);
    if (statSync(fullPath).isDirectory()) {
      files.push(...listFiles(fullPath));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}
