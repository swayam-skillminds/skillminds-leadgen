// What each lead type finds, in plain English (copy, not data: the list itself comes from
// the catalog when it answers).
export const FRIENDLY: Record<string, { title: string; line: string }> = {
  local_business: { title: "Local businesses", line: "Shops, clinics, caterers and venues in the places you choose." },
  hiring: { title: "Businesses hiring developers", line: "Companies with open tech jobs on their careers pages and job boards." },
  funding_news: { title: "Companies in the news", line: "Fresh funding, launches, expansions and new leaders." },
  decision_makers: { title: "The people in charge", line: "Founders and directors from team pages and public registers." },
  digital_audit: { title: "Websites that need help", line: "Slow, insecure or outdated sites, with what is wrong on each." },
  tenders: { title: "Public tenders", line: "Government buyers asking for IT work, with their deadlines." },
  registrations: { title: "Brand-new companies", line: "Businesses that just registered, straight from public registers." },
  tech_stack: { title: "Sites on old technology", line: "Businesses whose websites run outdated or specific software." },
  app_store: { title: "Apps that need love", line: "Apps with low ratings or no recent updates, and who makes them." },
};

