// ScamShield AI — DEMO MODE synthetic cases.
// Each case is a DETERMINISTIC, SYNTHETIC sample with a pre-built simulated report.
// Simulated tool outputs are explicitly labeled "(Simulated — demo)" and the report
// carries meta.simulated = true so the UI shows an unmistakable DEMO banner.
// These are NEVER passed off as live investigations.

export const DEMO_CASES = [
  {
    id: "legitimate",
    message:
      "Hi Sarah, just confirming our meeting tomorrow at 10am in the main conference room. I'll bring the quarterly report we discussed. Let me know if you need anything else beforehand. — John",
    sender: "john@companyname.com",
    expectedRisk: "Low Risk",
    simulatedReport: {
      risk_category: "Low Risk",
      investigation_status: "Completed",
      summary:
        "This appears to be a routine internal meeting confirmation. There is no urgency, no request for credentials or payments, and no suspicious links.",
      suspicious_indicators: [],
      sender_findings:
        "The sender address uses a normal corporate-style domain. No spoofing indicators are present in the text itself. (Simulated — demo)",
      url_findings: "No URLs are present in the message. (Simulated — demo)",
      tool_evidence: [
        { check: "Manipulation pattern scan", status: "derived", detail: "No urgency, impersonation, credential/OTP, or payment indicators detected. (Simulated — demo)" },
        { check: "URL extraction", status: "derived", detail: "No URLs found. (Simulated — demo)" },
        { check: "Domain reputation lookup", status: "unknown", detail: "Reputation not checked in demo mode — no live threat-intelligence API configured. (Simulated — demo)" },
      ],
      unknowns: ["Sender domain reputation was not verified (demo mode, no live API)."],
      recommended_actions: ["No action needed. If unsure, confirm meeting details through your usual work channel."],
      educational_guidance:
        "Legitimate work messages typically contain no urgency, no login links, and no requests for codes or payments. When in doubt, verify through a known channel.",
      detected_manipulation_methods: [],
    },
  },
  {
    id: "phishing",
    message:
      "URGENT: Your Amazon account is suspended! Verify immediately or lose access forever. Click here to confirm your identity: http://amaz0n-secure-verify.com/login and enter your password and the OTP we just sent. Failure to act in 24 hours will result in permanent account closure. Do not reply.",
    sender: "support@amaz0n-secure.com",
    expectedRisk: "High Risk",
    simulatedReport: {
      risk_category: "High Risk",
      investigation_status: "Completed",
      summary:
        "This message shows classic phishing hallmarks: false urgency, a look-alike domain, and a request for password plus one-time code. It is designed to steal credentials.",
      suspicious_indicators: [
        { indicator: "Urgency / threat", explanation: "Threatens permanent closure within 24 hours to force hasty action." },
        { indicator: "Look-alike domain", explanation: "Uses 'amaz0n' with a zero and a non-Amazon domain to impersonate Amazon." },
        { indicator: "Credential + OTP request", explanation: "Legitimate services never ask for your password or OTP via a link in a message." },
      ],
      sender_findings:
        "The sender domain (amaz0n-secure.com) does not belong to Amazon and uses an obfuscated spelling. Actual owner unknown. (Simulated — demo)",
      url_findings:
        "The link uses insecure HTTP and a deceptive domain. Pattern analysis indicates a credential-harvesting landing page. Reputation is unknown (no live API). (Simulated — demo)",
      tool_evidence: [
        { check: "Manipulation pattern scan", status: "derived", detail: "Urgency, impersonation, and credential/OTP request detected. (Simulated — demo)" },
        { check: "URL extraction", status: "derived", detail: "1 URL found: http://amaz0n-secure-verify.com/login — uses HTTP and typosquatted domain. (Simulated — demo)" },
        { check: "Domain reputation lookup", status: "unknown", detail: "No live threat-intelligence API configured; reputation unknown. A clean/unknown reputation is NOT proof of safety. (Simulated — demo)" },
      ],
      unknowns: ["Live domain reputation unavailable (no API configured).", "SPF/DKIM/DMARC cannot be verified without authenticated email headers (none provided)."],
      recommended_actions: [
        "Do not click the link or enter any credentials.",
        "If you already entered credentials, change your Amazon password from the official app/site and enable 2FA.",
        "Report the message to your email provider and delete it.",
      ],
      educational_guidance:
        "Phishing relies on urgency and look-alike domains to bypass scrutiny. Always navigate to a service by typing its official address or using its official app — never via a link in an urgent message.",
      detected_manipulation_methods: ["Urgency", "Impersonation", "Credential/OTP request"],
    },
  },
  {
    id: "impersonation",
    message:
      "Hi, this is Alex from IT support. We've detected unusual activity on your account and need to verify it. Please reply with your username and the verification code sent to your phone so we can secure it. This is urgent — don't tell anyone else, just me.",
    sender: "+1 555 010 9988",
    expectedRisk: "High Risk",
    simulatedReport: {
      risk_category: "High Risk",
      investigation_status: "Completed",
      summary:
        "This is a likely impersonation/IT-support scam. It asks for a username and a one-time code while insisting on secrecy — a combination no legitimate IT team would request by message.",
      suspicious_indicators: [
        { indicator: "Authority impersonation", explanation: "Claims to be IT support to borrow trust." },
        { indicator: "Credential/OTP request", explanation: "Asks for a verification code; legitimate IT never needs your OTP." },
        { indicator: "Secrecy pressure", explanation: "'Don't tell anyone else' isolates you from verification — a common fraud tactic." },
      ],
      sender_findings:
        "Sender is a mobile number, not a corporate IT channel. No verifiable identity. (Simulated — demo)",
      url_findings: "No URLs present. (Simulated — demo)",
      tool_evidence: [
        { check: "Manipulation pattern scan", status: "derived", detail: "Impersonation, OTP request, and secrecy pressure detected. (Simulated — demo)" },
        { check: "URL extraction", status: "derived", detail: "No URLs found. (Simulated — demo)" },
      ],
      unknowns: ["True identity of the sender cannot be verified from the message."],
      recommended_actions: [
        "Do not share any code or password.",
        "Contact your IT department through the official number/email listed on your company's intranet — not the one in this message.",
        "If you shared a code, change your password and sign out of all sessions from official channels.",
      ],
      educational_guidance:
        "Real IT teams never need your one-time code — they have their own access. Secrecy requests are a red flag: legitimate support encourages you to verify through official channels.",
      detected_manipulation_methods: ["Impersonation", "Credential/OTP request", "Authority pressure"],
    },
  },
  {
    id: "ambiguous",
    message:
      "Hey, I saw your listing. Is it still available? I can pay via bank transfer and I'll add a little extra for holding it. Just send me your sort code and account number so I can set up the payment today.",
    sender: "buyer_xyz_99",
    expectedRisk: "Insufficient Evidence",
    simulatedReport: {
      risk_category: "Insufficient Evidence",
      investigation_status: "Partial Result",
      summary:
        "This message is ambiguous. It resembles a common overpayment/fake-transfer marketplace scam, but without more context it cannot be confirmed. Caution is warranted.",
      suspicious_indicators: [
        { indicator: "Overpayment offer", explanation: "Offering 'a little extra' is a known fake-payment scam pattern." },
        { indicator: "Request for bank details", explanation: "Asks for sort code and account number early, before any verified transaction." },
      ],
      sender_findings:
        "Sender username is generic and unverified. No platform profile or reputation available. (Simulated — demo)",
      url_findings: "No URLs present. (Simulated — demo)",
      tool_evidence: [
        { check: "Manipulation pattern scan", status: "derived", detail: "Overpayment and early bank-detail request match known marketplace scam patterns, but context is insufficient to confirm. (Simulated — demo)" },
        { check: "URL extraction", status: "derived", detail: "No URLs found. (Simulated — demo)" },
        { check: "Sender reputation", status: "unknown", detail: "No platform reputation data available. (Simulated — demo)" },
      ],
      unknowns: ["Whether the buyer is verified on the marketplace platform.", "Whether a real payment would ever arrive."],
      recommended_actions: [
        "Keep all communication and payment on the marketplace platform's official system.",
        "Do not share bank details directly; use the platform's payment flow.",
        "Be cautious of overpayment — never refund 'extra' money before confirming the original payment cleared.",
      ],
      educational_guidance:
        "Overpayment scams send a fake 'extra' payment, then ask you to refund the difference before you discover the original was fraudulent. Stay on the platform and never refund money you haven't confirmed.",
      detected_manipulation_methods: ["Possible overpayment", "Early request for financial details"],
    },
  },
];