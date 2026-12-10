import { describe, expect, it } from "vitest";
import { renderCompassShell } from "../src/ui/screens/compass-screen";

describe("companion UI shell", () => {
  it("creates one stable shell with the exact visual preview and nine bins", () => {
    const html = renderCompassShell(true);

    expect(html.match(/<main\b/g)).toHaveLength(1);
    expect(html).toContain('width="240"');
    expect(html).toContain('height="120"');
    expect(html.match(/data-bin="\d"/g)).toHaveLength(9);
    expect(html).toContain("Guided Sweep Lab");
    expect(html).toContain("Temporary raw axis");
  });

  it("keeps development controls hidden in production mode", () => {
    const html = renderCompassShell(false);

    expect(html).toContain('class="dev-panel is-hidden"');
    expect(html).toContain('class="panel calibration-panel is-hidden"');
  });
});
