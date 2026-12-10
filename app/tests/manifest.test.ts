import { describe, expect, it } from "vitest";
import manifest from "../app.json";
import packageJson from "../package.json";

describe("app manifest", () => {
  it("is valid EchoCompass JSON", () => {
    expect(manifest.package_id).toBe("com.dionmiroy.echocompass");
    expect(manifest.name).toBe("EchoCompass");
    expect(manifest.name).not.toContain("Even");
  });

  it("uses the 0.3.3 release contract", () => {
    expect(manifest.version).toBe("0.3.3");
    expect(packageJson.version).toBe("0.3.3");
    expect(manifest.version).toBe(packageJson.version);
    expect(manifest.edition).toBe("202601");
    expect(manifest.entrypoint).toBe("index.html");
    expect(manifest.supported_languages).toEqual(["en"]);
  });

  it("pins the SDK exactly to the manifest minimum", () => {
    expect(packageJson.dependencies["@evenrealities/even_hub_sdk"]).toBe("0.0.11");
    expect(manifest.min_sdk_version).toBe("0.0.11");
    expect(manifest.min_app_version).toBe("2.0.0");
  });

  it("uses object permissions and only requests G2 microphone", () => {
    expect(Array.isArray(manifest.permissions)).toBe(true);
    expect(manifest.permissions.every((permission) => typeof permission === "object")).toBe(true);
    expect(manifest.permissions.map((permission) => permission.name)).toEqual(["g2-microphone"]);
    expect(manifest.permissions[0].desc).toBe(
      "Captures ambient audio through the G2 microphones to calculate relative sound level, frequency information and an approximate head-sweep direction."
    );
  });

  it("does not request network, location, camera, album, or phone microphone", () => {
    const permissions = manifest.permissions.map((permission) => permission.name);

    expect(permissions).not.toContain("network");
    expect(permissions).not.toContain("location");
    expect(permissions).not.toContain("camera");
    expect(permissions).not.toContain("album");
    expect(permissions).not.toContain("phone-microphone");
  });

  it("does not include legacy manifest fields", () => {
    expect("id" in manifest).toBe(false);
    expect("entry" in manifest).toBe(false);
    expect("description" in manifest).toBe(false);
    expect("template" in manifest).toBe(false);
  });

  it("uses the expected 0.3.3 package filenames", () => {
    expect(packageJson.scripts.pack).toContain("release/echocompass-0.3.3.ehpk");
    expect(packageJson.scripts["pack:check"]).toContain("release/echocompass-0.3.3.ehpk");
    expect(packageJson.scripts.verify).toContain("check:release");
  });
});
