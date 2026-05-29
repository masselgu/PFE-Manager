import LegalDocumentPage from "./LegalDocumentPage";
import { PRIVACY_POLICY } from "@/content/legalDocuments";

export default function PrivacyPage() {
  return (
    <LegalDocumentPage
      title="Privacy Policy"
      subtitle="How we collect, use, and protect your information."
      sections={PRIVACY_POLICY}
    />
  );
}
