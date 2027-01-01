import { describe, expect, it } from "vitest";
import { csvEscape, toCsv } from "../csv";

describe("csv", () => {
  it("keeps formulas as text", () => {
    expect(csvEscape("=HYPERLINK(\"http://x\",\"hi\")")).toBe(`"'=HYPERLINK(""http://x"",""hi"")"`);
    expect(csvEscape("+1")).toBe("'+1");
    expect(csvEscape("-2")).toBe("'-2");
    expect(csvEscape("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvEscape("\tx")).toBe("'\tx");
  });

  it("leaves numbers and ordinary text alone", () => {
    expect(csvEscape(-3)).toBe("-3");
    expect(csvEscape("Côte d'Ivoire")).toBe("Côte d'Ivoire");
    expect(csvEscape("Kenya, Republic of")).toBe('"Kenya, Republic of"');
  });

  it("starts with a byte-order mark and uses CRLF", () => {
    expect(toCsv(["A", "B"], [["1", "2"]])).toBe("\uFEFFA,B\r\n1,2");
  });
});
