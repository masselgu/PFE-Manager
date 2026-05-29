import LegalDocumentPage from "./LegalDocumentPage";
import { TERMS_OF_SERVICE } from "@/content/legalDocuments";

export default function TermsPage() {
  return (
    <LegalDocumentPage
      title="Terms of Service"
      subtitle="Rules for using the PFE Manager platform."
      sections={TERMS_OF_SERVICE}
      markdownPath="/terms-of-service.md"
    />
  );
}
