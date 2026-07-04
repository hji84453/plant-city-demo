import { formatRateFormula, formatSignedRate } from "../src/ui/format";
import { shortcutTools, shouldShowToolButton, toolDisplayOrder } from "../src/ui/toolConfig";

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) throw new Error(`${message}: expected ${expected}, got ${actual}`);
}

assertEqual(formatSignedRate(1.6), "+2", "positive rates should be rounded to whole numbers");
assertEqual(formatSignedRate(-1.4), "-1", "negative rates should be rounded to whole numbers");
assertEqual(formatSignedRate(0.4), "0", "small positive rates should round to zero");
assertEqual(
  formatRateFormula("阳光", 1.2, [
    { label: "高地", multiplier: 1.5 },
    { label: "晶塔", multiplier: 2 },
    { label: "时光荆棘", multiplier: 1.5 }
  ]),
  "阳光1.2/s x1.5(高地)x2(晶塔)x1.5(时光荆棘)=5.4/s",
  "rate formulas should show each multiplier and final rate"
);
assertEqual(formatRateFormula("阳光", 1.1, []), "阳光1.1/s", "rate formulas without multipliers should stay compact");

assertEqual(toolDisplayOrder[0], "inspect", "inspect should stay first in the toolbar");
assertEqual(toolDisplayOrder[1], "solar", "basic sunlight production should be surfaced before conduits");
assertEqual(toolDisplayOrder[4], "vine", "vine should stay near early production tools");
assertEqual(toolDisplayOrder[5], "spire", "spire should appear before storage and late-game tools");

assertEqual(shortcutTools.F, "inspect", "F should switch to inspect mode");
assertEqual(shortcutTools.X, "remove", "X should switch to remove mode");

assertEqual(shouldShowToolButton("inspect", "locked"), true, "inspect should remain visible even if it has no unlock state");
assertEqual(shouldShowToolButton("remove", "locked"), true, "remove should remain visible even if it has no unlock state");
assertEqual(shouldShowToolButton("solarLens", "日冕透镜尚未解锁"), false, "locked plant buildings should be hidden");
