"use client";

/** The name and the mail host stay apart until someone chooses Contact us or Report a problem. */
const CONTACT_USER = "BolyardGarage";
const CONTACT_DOMAIN = "gmail.com";
const CONTACT_SUBJECT = "Noble Bereans";
const PROBLEM_SUBJECT = "Noble Bereans problem";

export function buildContactMailto(subject: string = CONTACT_SUBJECT): string {
  const at = String.fromCharCode(64);
  const address = CONTACT_USER.concat(at, CONTACT_DOMAIN);
  return "mailto:".concat(address, "?subject=", encodeURIComponent(subject));
}

export function ContactUs() {
  return (
    <button
      type="button"
      data-testid="contact-us"
      className="inline-flex items-center justify-start bg-transparent p-0 text-left text-lg text-grove-deep underline"
      onClick={() => {
        window.location.assign(buildContactMailto());
      }}
    >
      Contact us
    </button>
  );
}

export function ReportProblem() {
  return (
    <button
      type="button"
      data-testid="report-problem"
      className="w-full rounded-2xl border border-grove px-4 text-lg text-grove-deep"
      onClick={() => {
        window.location.assign(buildContactMailto(PROBLEM_SUBJECT));
      }}
    >
      Report a problem
    </button>
  );
}
