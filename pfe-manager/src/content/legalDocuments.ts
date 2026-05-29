export type LegalSection = { title: string; paragraphs: string[] };

export const TERMS_OF_SERVICE: LegalSection[] = [
  {
    title: "1. Purpose",
    paragraphs: [
      "PFE Manager is an academic platform for managing end-of-studies projects (PFE): teams, topics, submissions, defenses, and communication between students, supervisors, and administrators.",
    ],
  },
  {
    title: "2. Eligibility",
    paragraphs: [
      "Access is limited to users pre-approved by the institution (whitelist). You must provide accurate information when creating your account (NumApogée for students, institutional email for staff).",
    ],
  },
  {
    title: "3. Account security",
    paragraphs: [
      "You are responsible for keeping your password confidential. Notify your administrator immediately if you suspect unauthorized access.",
      "Passwords must meet the platform security policy: at least 8 characters, upper and lower case, a number, a special character, and no common or predictable patterns.",
    ],
  },
  {
    title: "4. Acceptable use",
    paragraphs: [
      "Use the platform only for legitimate academic PFE activities.",
      "Do not upload malicious files or content that violates university rules.",
      "Respect other users in messages and announcements.",
      "Do not attempt to access data outside your role or filière scope.",
    ],
  },
  {
    title: "5. Academic content",
    paragraphs: [
      "Submissions, topics, and grades remain subject to your department's official regulations. The platform is a tool; final academic decisions belong to the institution.",
    ],
  },
  {
    title: "6. Data and privacy",
    paragraphs: [
      "Personal data (name, email, NumApogée, filière, submissions) is processed to operate the service. See our Privacy Policy for details.",
    ],
  },
  {
    title: "7. Availability",
    paragraphs: [
      "We aim for reliable service but do not guarantee uninterrupted access. Maintenance or technical issues may occur.",
    ],
  },
  {
    title: "8. Changes",
    paragraphs: [
      "These terms may be updated. Continued use after changes constitutes acceptance of the revised terms.",
    ],
  },
  {
    title: "9. Contact",
    paragraphs: [
      "For access issues or account problems, contact your PFE administrator or department coordinator.",
    ],
  },
];

export const PRIVACY_POLICY: LegalSection[] = [
  {
    title: "1. Data we collect",
    paragraphs: [
      "Account data: name, email (when provided), NumApogée, role, filière, department, and profile preferences.",
      "Academic data: team membership, topics, submissions, defense schedules, grades, and messages sent through the platform.",
      "Technical data: login timestamps and basic usage needed to secure and operate the service.",
    ],
  },
  {
    title: "2. How we use data",
    paragraphs: [
      "To authenticate users and enforce role-based access.",
      "To manage the PFE workflow (teams, topics, submissions, defenses).",
      "To send service-related emails such as password reset links when requested.",
    ],
  },
  {
    title: "3. Who can see your data",
    paragraphs: [
      "Students see data scoped to their filière and team as configured by administrators.",
      "Teachers and encadrants see teams and submissions they supervise.",
      "Administrators and chefs de département may access broader institutional data required for PFE management.",
    ],
  },
  {
    title: "4. Data retention",
    paragraphs: [
      "Data is retained for the academic year and as required by institutional policy. Administrators may archive or remove data after the PFE cycle ends.",
    ],
  },
  {
    title: "5. Your rights",
    paragraphs: [
      "You may update profile fields (phone, bio, avatar) from your account settings.",
      "For corrections or deletion requests, contact your PFE administrator.",
    ],
  },
  {
    title: "6. Security",
    paragraphs: [
      "Passwords are stored using industry-standard hashing. Access tokens are used for authenticated API requests.",
    ],
  },
  {
    title: "7. Contact",
    paragraphs: [
      "Questions about privacy should be directed to your department's PFE coordinator or system administrator.",
    ],
  },
];

export const LEGAL_LAST_UPDATED = "May 2026";
