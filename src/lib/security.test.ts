import { describe, expect, it } from "vitest";
import { checkPassword } from "./passwordpolicy";
import { currentTotp, hashRecoveryCode, newRecoveryCodes, newTotpSecret, verifyTotp } from "./totp";
import { open, seal } from "./secretbox";
import { clientIp, throttleState } from "./throttle";

describe("Passwortregeln", () => {
  const me = { firstName: "Erika", lastName: "Mustermann", email: "erika.m@example.test" };
  it("akzeptiert lange Sätze ohne Sonderzeichen", () => {
    expect(checkPassword("Kaffee am Montag ist super", me).ok).toBe(true);
    expect(checkPassword("xK9#mq2Lp0zv", me).ok).toBe(true);
  });
  it("lehnt kurze, häufige und wiederholte Passwörter ab", () => {
    expect(checkPassword("Sommer2026!", me).ok).toBe(false);
    expect(checkPassword("Passwort1234", me).ok).toBe(false);
    expect(checkPassword("aaaaaaaaaaaaaaaa", me).ok).toBe(false);
    expect(checkPassword("ababababababab", me).ok).toBe(false);
  });
  it("lehnt Namen, E-Mail-Teile und TeamPayer ab", () => {
    expect(checkPassword("Erika liebt Frühstück 77", me).ok).toBe(false);
    expect(checkPassword("Mustermann-Kasse-2026x", me).ok).toBe(false);
    expect(checkPassword("Teampayer ist toll 2026", me).ok).toBe(false);
  });
});

describe("Zwei-Faktor (TOTP)", () => {
  const secret = newTotpSecret();
  const now = Date.UTC(2026, 11, 15, 12, 0, 0);
  it("akzeptiert den aktuellen Code und das Nachbarfenster", () => {
    expect(verifyTotp(secret, currentTotp(secret, now), null, now)).not.toBeNull();
    expect(verifyTotp(secret, currentTotp(secret, now - 30_000), null, now)).not.toBeNull();
  });
  it("lehnt abgelaufene, falsche und bereits benutzte Codes ab", () => {
    expect(verifyTotp(secret, currentTotp(secret, now - 120_000), null, now)).toBeNull();
    expect(verifyTotp(secret, "12345", null, now)).toBeNull();
    const step = verifyTotp(secret, currentTotp(secret, now), null, now)!;
    expect(verifyTotp(secret, currentTotp(secret, now), step, now)).toBeNull();
  });
  it("erzeugt 10 verschiedene Wiederherstellungscodes, Hash ignoriert Schreibweise", () => {
    const codes = newRecoveryCodes();
    expect(new Set(codes).size).toBe(10);
    expect(hashRecoveryCode(codes[0])).toBe(hashRecoveryCode(" " + codes[0].toUpperCase().replace("-", "") + " "));
  });
  it("verschlüsselt das Geheimnis und erkennt Manipulation", () => {
    process.env.APP_SECRET = "x".repeat(40);
    const box = seal(secret);
    expect(box).not.toContain(secret);
    expect(open(box)).toBe(secret);
    const parts = box.split(".");
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("A") ? "BB" : "AA");
    expect(() => open(parts.join("."))).toThrow();
  });
});

describe("Anmelde-Bremse", () => {
  it("sperrt ab 5 Fehlversuchen pro Konto bzw. 30 pro IP", () => {
    expect(throttleState(4, 0).blocked).toBe(false);
    expect(throttleState(5, 0).blocked).toBe(true);
    expect(throttleState(0, 30).blocked).toBe(true);
  });
});

describe("Adresse des Aufrufers", () => {
  it("nimmt den Eintrag des eigenen Proxys, nicht den vom Aufrufer gesetzten", () => {
    expect(clientIp("1.2.3.4, 203.0.113.7")).toBe("203.0.113.7");
    expect(clientIp("203.0.113.7")).toBe("203.0.113.7");
    expect(clientIp(null)).toBeNull();
  });
});
