import { describe, expect, it } from "vitest";
import { daadId, moeDeadline } from "./parse";

describe("moeDeadline (O26)", () => {
  it("reads the deadline from a Ministry card's text", () => {
    expect(
      moeDeadline(
        "Ufadhili kamiliScholarship za Shahada ya UzamiliCALL FOR APPLICATIONS FOR SCHOLARSHIP OPPORTUNITIES FOR TANZANIAN APPLICANTSMwisho wa maombi: February 15, 2027 at 8:00 AMAngalia PDFPakua",
      ),
    ).toBe("February 15, 2027 at 8:00 AM");
  });

  it("keeps the dash a list of names shows instead of a deadline", () => {
    expect(
      moeDeadline("MAJINA WALIOTEULIWA UFADHILI MASTERS IITMMwisho wa maombi: -Angalia PDFPakua"),
    ).toBe("-");
  });

  it("gives nothing when the card has no deadline line", () => {
    expect(moeDeadline("Some other card")).toBeUndefined();
  });
});

describe("daadId (O26)", () => {
  it("reads the scholarship id from a DAAD result link", () => {
    expect(
      daadId(
        "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?status=&origin=213&page=1&detail=50026397&page=1",
      ),
    ).toBe("50026397");
    expect(daadId("https://www2.daad.de/deutschland/")).toBeNull();
  });
});
