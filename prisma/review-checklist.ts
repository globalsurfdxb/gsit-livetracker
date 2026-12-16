/** Review stage (Afzal): independent business and customer verification. Subtitles group the checks. */
export interface ChecklistSeedItem {
  text: string;
  section?: string;
  detail?: string;
}

export const REVIEW_CHECKLIST: ChecklistSeedItem[] = [
  { section: "Content Relevance & Accuracy", text: "Page relevance and accuracy", detail: "Confirm the page represents the intended service and matches what GS IT delivers. Flag any obvious mismatch or doubtful claim." },
  { section: "Content Relevance & Accuracy", text: "Grammar and readability", detail: "Check whether the content is clear, professional and understandable to customers. Detailed proofreading is covered by the Content Team." },
  { section: "Content Relevance & Accuracy", text: "Content completeness", detail: "Check for obvious missing sections, placeholders, repeated or unrelated content. Confirm FAQs, use cases and related services are relevant." },
  { section: "GS IT Brand & Company Information", text: "Company identity and branding", detail: "Confirm the correct GS IT name, logo, legal identity and business positioning are used consistently." },
  { section: "GS IT Brand & Company Information", text: "Company statistics", detail: "Confirm company figures, establishment date and experience claims are consistent with approved company records." },
  { section: "GS IT Brand & Company Information", text: "Certifications and commitments", detail: "Check important certifications, partner credentials, SIRA references, support, SLA and warranty claims against approved information." },
  { section: "Major SEO Reverification", text: "Titles, descriptions and headings", detail: "Check priority pages to confirm SEO titles, meta descriptions, H1s and social sharing details represent the correct page." },
  { section: "Major SEO Reverification", text: "Redirects and links", detail: "Check important old URLs, internal links and external references for incorrect destinations or broken links." },
  { section: "Major SEO Reverification", text: "Live indexing and sitemap", detail: "Review the SEO team's final report and confirm the live url, indexable and included in the production sitemap." },
  { section: "OEM & Partner Verification", text: "OEM names, products and logos", detail: "Confirm OEM names, product names and logos are correct and associated with the relevant services or products." },
  { section: "OEM & Partner Verification", text: "Partner status and discontinued brands", detail: "Check partner-status claims and ensure discontinued brands are not presented as current offerings. Check for Avaya, Buffalo or ClearOne references that still present them as current offerings." },
  { section: "Images & Visual Content", text: "Image and content alignment", detail: "Confirm that images, diagrams and product visuals are relevant to the respective page and its content." },
  { section: "Images & Visual Content", text: "Image quality and presentation", detail: "Check for visibly poor-quality, stretched, repeated or incorrectly displayed images, including on mobile." },
  { section: "Contact & Conversion Elements", text: "Contact details and destinations", detail: "Verify +971 4 578 6518, hello@gs-it.ae and the approved SIT Tower, Dubai Silicon Oasis, Dubai, UAE address wherever displayed. Open the phone, email, WhatsApp, Maps and social links to verify their destinations." },
  { section: "Contact & Conversion Elements", text: "Enquiry buttons, forms and chat", detail: "Confirm the main enquiry CTAs, forms and Zoho Chat are visible and lead to the intended enquiry options." },
  { section: "Contact & Conversion Elements", text: "Sales receipt confirmation", detail: "Review QA test results and confirm that enquiries reach the correct destination." },
  { section: "Website Functionality & Consistency", text: "Navigation and customer journey", detail: "Perform a basic customer journey check to confirm customers can find services and reach the relevant enquiry option." },
  { section: "Website Functionality & Consistency", text: "Page and title uniformity", detail: "Compare representative pages to confirm consistency in service naming, headings, layout, CTAs and overall presentation." },
];
