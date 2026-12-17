/** Detailed stage checklists. `section` is an optional subtitle that groups items; `detail` says what to verify. */
export interface ChecklistSeedItem {
  text: string;
  section?: string;
  detail?: string;
}

/** Review stage (Afzal): independent business and customer verification. */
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

/** Technical stage (Team 4, Development): pre-live checks. */
export const TECH_CHECKLIST: ChecklistSeedItem[] = [
  { text: "Content and layout", detail: "Approved copy is in place, matching the Figma design where one exists; layout and spacing are consistent across templates." },
  { text: "Navigation and interactions", detail: "Header, footer, mega menu, mobile menu, breadcrumbs, buttons, tabs, sliders, downloads and back-to-top all work." },
  { text: "Responsive and accessibility", detail: "Desktop, tablet and mobile layouts are correct; keyboard navigation and visible focus work." },
  { text: "Form submission to backend", detail: "Validation, error and success messages, and duplicate handling work; each submission saves to the backend and sends the notification email." },
  { text: "Contact channels", detail: "Phone, email and Zoho Chat work; floating widgets don't cover fields or buttons." },
  { text: "Technical SEO and tracking", detail: "Metadata, canonicals, schema and redirect map are in place; sitemap, robots file and 404 page are ready; GA4/GTM tags are set up; staging is noindex." },
  { text: "Performance", detail: "Images, fonts and scripts are optimised; lazy loading and caching work." },
  { text: "Staging release", detail: "Code reviewed, HTTPS on staging, and no test data, debug output or development links left." },
];

/** QA stage (Team 5A): pre-live checks. */
export const QA_CHECKLIST: ChecklistSeedItem[] = [
  { text: "Content and layout", detail: "Content matches the approved copy; no missing sections, distorted images, overlap or layout shifts." },
  { text: "Devices and browsers", detail: "Tested on desktop, tablet, a real iPhone and a real Android phone, in Chrome, Safari, Edge and Firefox." },
  { text: "Navigation and buttons", detail: "All menus, links, service cards, downloads and enquiry buttons go to the right place, and the whole button area is clickable." },
  { text: "Forms and contact channels", detail: "Valid, invalid and double submissions behave correctly; the enquiry reaches the backend and inbox; call, email, WhatsApp and Zoho Chat work." },
  { text: "Loading and console", detail: "Pages load acceptably on a slow connection; no console errors or broken resources." },
  { text: "Regression", detail: "After a shared component is fixed, the affected page and one other page that uses it are retested." },
  { text: "Bug closure and sign-off", detail: "Every issue is logged in GSBlueprint with evidence; Critical and High bugs are fixed and retested; QA confirms no unlogged bugs remain on the page." },
];

/** SEO stage (Ganesh): final SEO checks before and after launch. */
export const SEO_CHECKLIST: ChecklistSeedItem[] = [
  { text: "Final keyword mapping", detail: "Assign each priority page its primary keyword, supporting terms and customer search intent. Check that similar pages, such as IT AMC and Managed IT, each answer a distinct customer need." },
  { text: "Existing ranking protection", detail: "Compare old and new versions of pages generating traffic, backlinks or enquiries. Confirm that valuable topics, headings and supporting information survive the migration." },
  { text: "Final URL structure", detail: "Confirm the production URL for each page. Use clear, lowercase, hyphenated slugs for new pages. Record approval and a redirect for changes to established URLs." },
  { text: "SEO titles and meta descriptions", detail: "Check each implemented title and description against the approved copy. Confirm they are unique, describe the correct service and read naturally. Use character ranges as editorial guides." },
  { text: "Social sharing previews", detail: "Preview priority URLs for sharing. Check the page-specific title, description and image. For example, the Boardroom page should display boardroom copy and imagery." },
  { text: "Headings and on-page content", detail: "Confirm that the H1, page title, primary keyword, search intent and actual service offering are aligned. Check the primary H1, logical H2 and H3 headings, natural keyword usage and relevant Dubai/UAE references. Confirm the visible content answers the intended search query." },
  { text: "AI search and direct answers", detail: "Verify that priority pages define the service, answer genuine buying questions and include relevant GS IT expertise. Important comparisons, tables and lists should be available as readable page text." },
  { text: "Internal links and breadcrumbs", detail: "Follow links from menus, parent pages, related services and breadcrumbs. Check that priority pages are reachable, anchor text describes the destination and links point directly to final URLs. Include external links as well." },
  { text: "Canonicals and duplicates", detail: "Inspect canonical URLs on service, category and product templates. Check domain variants, pagination, filters and parameters for conflicting or unintended duplicate URLs." },
  { text: "Structured data and local SEO", detail: "Validate applicable Organisation, LocalBusiness, Service, Product, Article and Breadcrumb markup. Match business details to visible page content and the approved Google Business Profile." },
  { text: "Redirect validation", detail: "Test Vipin’s complete redirect map before launch and again on production. Verify the correct destination in one permanent hop. Investigate chains, loops, temporary redirects on permanent moves and unrelated destinations." },
  { text: "Staging and production indexing", detail: "Verify that gsit-pink.vercel.app is excluded from indexing. At launch, check live pages and response headers for inherited noindex, password protection or crawl blocks. Confirm staging remains protected or redirects as planned." },
  { text: "Sitemap and robots.txt", detail: "Confirm the sitemap includes canonical, indexable production URLs returning HTTP 200. Check automatic inclusion of eligible product pages, accurate modification dates and the live sitemap reference in robots.txt." },
  { text: "Website crawl and 404 handling", detail: "Crawl staging and production. Review broken links, missing metadata, duplicate pages, missing resources and staging references. An unknown URL should return HTTP 404 and offer working links to services and the store." },
  { text: "Images and performance", detail: "Review informative image alt text, image dimensions and loading behaviour. Test representative mobile and desktop templates. Record pre-launch performance results and review field Core Web Vitals when available." },
  { text: "Analytics and baseline", detail: "Verify the production GA4 property and GTM container. Record existing rankings, organic landing-page traffic, enquiries, conversion rate and Core Web Vitals. Save search-result examples for priority terms." },
  { text: "Post-launch search monitoring", detail: "Submit the live sitemap to Google Search Console and Bing Webmaster Tools. Inspect priority URLs. Review indexing and unexpected 404s daily for two weeks, then weekly during the initial monitoring period." },
];

/** Marketing stage (Vipin): page-level checks against the template. */
export const MKT_CHECKLIST: ChecklistSeedItem[] = [
  { text: "Hero banner", detail: "The banner title names the correct service, and the layout and image match the template." },
  { text: "Call to action", detail: "The button wording is clear and the button opens the correct form or page." },
  { text: "Related service cards", detail: "The cards are relevant to the page, link to the right pages, and have no empty or duplicate cards." },
  { text: "Page flow and sections", detail: "The page follows the template order (banner → intro → sections → related services → enquiry), with no missing or pointless sections." },
  { text: "Enquiry form", detail: "The form is present, its fields show correctly, and the submit button is visible and clickable." },
];

/** Marketing sign-off stage (Vipin), after QA and before Review: site-wide consistency, migration and launch checks. */
export const MKT_SIGNOFF_CHECKLIST: ChecklistSeedItem[] = [
  { text: "Banner and CTA uniformity", detail: "Compare banner layout, heading length, image placement and primary button across similar pages. Buttons offering the same action should use consistent wording and take customers to the expected destination." },
  { text: "Website structure and service coverage", detail: "Compare the approved service list with the desktop and mobile menus. Confirm customers can find Managed IT, ICT Infrastructure, Cybersecurity, Cloud & AI, AV, ELV, and Products & Licensing under the correct categories." },
  { text: "Page uniformity", detail: "Compare pages of the same type side by side. Check that service pages follow the approved structure for the banner, introduction, main sections, related services and enquiry. Check product and category pages against their own templates." },
  { text: "Title and heading uniformity", detail: "Compare the menu label, breadcrumb, banner title and main heading. Confirm they identify the same service and use consistent terminology and capitalisation. Similar pages should follow a common naming style while clearly identifying their individual offerings." },
  { text: "Section and design uniformity", detail: "Check recurring headings, cards, icons, spacing, colours, FAQs and Related Services against the approved design. Verify that each section included on a page serves a clear purpose." },
  { text: "Customer journey", detail: "Starting from the homepage, find a service, understand the offer and reach the correct enquiry form. Repeat on mobile for a service buyer, a product buyer and an existing customer seeking support." },
  { text: "Existing URL inventory", detail: "Combine the old-site crawl, sitemap, Search Console and GA4 landing pages. Include campaign pages, PDFs, brochures and images with backlinks. Mark each URL Keep, Redirect, Merge or Remove and flag those generating traffic or leads." },
  { text: "Redirect and consolidation map", detail: "Record the exact destination for each changed URL. Review Synology series and use-case pages, Azure DR, Veeam Data Backup and Acronis Data Backup individually. Confirm each replacement covers the original topic and send the map to Ganesh." },
  { text: "Discontinued partners", detail: "Check the removal of Avaya, Buffalo and ClearOne from current offerings, menus and partner listings. Map each retired URL to a relevant replacement or specify a 404/410 response where no replacement exists." },
  { text: "Campaign and external-link continuity", detail: "Identify landing pages used in Google Ads, Google Business Profile, LinkedIn, directories, QR codes, email signatures and brochures. Test their destinations and assign updates for links GS IT controls." },
  { text: "Content freeze", detail: "Agree when edits to the old site stop. Record any approved change after the freeze and update the new page, redirect map or campaign destination before launch." },
  { text: "Go/no-go decision", detail: "Collect team sign-offs and Afzal’s findings. Confirm backup restoration, old-hosting availability, rollback ownership and team availability. Submit the readiness report to management and schedule launch early in the working week." },
  { text: "Post-launch follow-up", detail: "Review traffic, leads and migration issues with Ganesh weekly for the first 4–6 weeks. Assign fixes for missed URLs and retain migration redirects for at least 12 months." },
];
