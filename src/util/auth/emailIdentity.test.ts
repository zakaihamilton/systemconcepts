import {
	emailIdentityKey,
	emailIdentityPattern,
	gmailIdentityLocalPart,
} from "./emailIdentity";

describe("Gmail email identity matching", () => {
	it("folds dots and the googlemail.com alias for personal Gmail addresses", () => {
		expect(emailIdentityKey(" Jane.Smith@GoogleMail.com ")).toBe(
			"janesmith@gmail.com",
		);
		expect(emailIdentityKey("Jane.Smith@GMAIL.COM")).toBe(
			"janesmith@gmail.com",
		);
	});

	it("matches Gmail dot variants across both Gmail domains", () => {
		const pattern = emailIdentityPattern("jane.smith@gmail.com");

		expect(pattern.test("jane.smith@gmail.com")).toBe(true);
		expect(pattern.test("janesmith@gmail.com")).toBe(true);
		expect(pattern.test("j.a.n.e.s.m.i.t.h@googlemail.com")).toBe(true);
		expect(pattern.test("jane.smyth@gmail.com")).toBe(false);
		expect(pattern.test("janesmith@example.com")).toBe(false);
	});

	it("keeps dots significant for other domains", () => {
		const pattern = emailIdentityPattern("first.last@example.com");

		expect(pattern.test("first.last@example.com")).toBe(true);
		expect(pattern.test("firstlast@example.com")).toBe(false);
		expect(pattern.test("first.last@googlemail.com")).toBe(false);
		expect(emailIdentityKey("First.Last@Example.com")).toBe(
			"first.last@example.com",
		);
	});

	it("returns a canonical local part only for Gmail addresses", () => {
		expect(gmailIdentityLocalPart("Jane.Smith@googlemail.com")).toBe(
			"janesmith",
		);
		expect(gmailIdentityLocalPart("jane.smith@example.com")).toBeNull();
	});
});
