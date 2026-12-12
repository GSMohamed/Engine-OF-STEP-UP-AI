"""P0 — Curated anchor additions from the evidence-backed auto-alias queue.

The gold-annotation analysis showed high-frequency REAL resume terms that ESCO
does not carry as skill entries (software products: Excel, Word, SAP, AutoCAD,
Windows...). ESCO models these only as generic capabilities ('use spreadsheets
software'). These terms carry massive human evidence (hundreds-to-thousands of
gold annotations each) — they deserve curated local anchors, each linked to
its ESCO broader concept where one exists.

Every curated anchor is:
  - source: 'curated' (human-reviewed, evidence = gold annotation counts)
  - optionally linked to the ESCO generic concept via 'broader'
This is the auto-alias queue mechanism the roadmap promised for P0.
"""
import json

ANCHORS = "/home/z/my-project/data/processed/anchors.json"

# term variants -> (local id, label, ESCO broader concept uri or None)
# broader uris taken from the ESCO snapshot (real, verified):
#   use spreadsheets software / use presentation software / use word
#   processors / use email / operate sap? etc. — resolved below at build time.
CURATED = {
    "excel": "Excel", "ms excel": "Excel", "microsoft excel": "Excel",
    "word": "Microsoft Word", "ms word": "Microsoft Word",
    "microsoft word": "Microsoft Word",
    "powerpoint": "Microsoft PowerPoint", "ms powerpoint": "Microsoft PowerPoint",
    "microsoft powerpoint": "Microsoft PowerPoint",
    "outlook": "Microsoft Outlook", "ms outlook": "Microsoft Outlook",
    "microsoft outlook": "Microsoft Outlook",
    "ms office": "Microsoft Office", "microsoft office": "Microsoft Office",
    "office 365": "Microsoft Office", "office suite": "Microsoft Office",
    "sap": "SAP", "sap erp": "SAP",
    "autocad": "AutoCAD", "auto cad": "AutoCAD",
    "tally": "Tally", "tally erp": "Tally",
    "windows": "Microsoft Windows", "microsoft windows": "Microsoft Windows",
    "windows server": "Microsoft Windows",
    "tfs": "Team Foundation Server",
    "photoshop": "Adobe Photoshop", "adobe photoshop": "Adobe Photoshop",
    "illustrator": "Adobe Illustrator", "adobe illustrator": "Adobe Illustrator",
    "jira": "Jira", "confluence": "Confluence",
    "erp": "ERP systems", "crm": "CRM software",
    "hris": "HRIS", "quickbooks": "QuickBooks",
    "solidworks": "SolidWorks", "catia": "CATIA",
    "primavera": "Primavera", "revit": "Revit",
    "matlab simulink": "Simulink",
    "microsoft dynamics": "Microsoft Dynamics", "dynamics 365": "Microsoft Dynamics",
    "google sheets": "Google Sheets", "google docs": "Google Docs",
    "google analytics": "Google Analytics",
    "servicenow": "ServiceNow", "salesforce": "Salesforce",
    "vmware": "VMware", "vsphere": "VMware vSphere",
    "trello": "Trello", "asana": "Asana", "slack": "Slack",
    "fortran": "Fortran", "cobol": "COBOL", "assembly": "Assembly",
    "laravel": "Laravel", "codeigniter": "CodeIgniter", "zend": "Zend Framework",
    "wcf": "Windows Communication Foundation", "wpf": "Windows Presentation Foundation",
    "entity framework": "Entity Framework", "linq": "LINQ",
    "winforms": "Windows Forms", "webforms": "ASP.NET Web Forms",
}

# Domain-capability anchors: ESCO models these capabilities only as long
# phrased actions ('carry out quality control in ...'); the CV world writes
# them as compact nouns ('quality control'). We curate the compact form as a
# local anchor linked to the closest real ESCO concept (broader), so the
# compact CV term still lands on a government-backed id.
DOMAIN = {
    "quality control": ("quality control", "quality control"),
    "quality assurance": ("quality assurance", "quality control"),
    "qa qc": ("quality control", "quality control"),
    "preventive maintenance": ("preventive maintenance", "maintain equipment"),
    "data entry": ("data entry", "supervise data entry"),
    "air conditioning": ("air conditioning", "maintain air conditioning systems"),
    "hvac": ("HVAC", "maintain air conditioning systems"),
    "fire alarm": ("fire alarm systems", "perform maintenance on fire alarm systems"),
    "fire fighting": ("fire fighting", "fire safety"),
    "spare parts": ("spare parts", "maintain availability of spare parts"),
    "computer hardware": ("computer hardware", "maintain computer hardware"),
    "troubleshooting": ("troubleshooting", "troubleshoot"),
    "trouble shooting": ("troubleshooting", "troubleshoot"),
    "preventive": ("preventive maintenance", "maintain equipment"),
    "teamwork": ("teamwork", "teamwork principles"),
    "communication skills": ("communication skills", "communication"),
    "soft skills": ("soft skills", "communication"),
}


def main():
    d = json.load(open(ANCHORS, encoding="utf-8"))
    labels, anchors = d["labels"], d["anchors"]
    snap = json.load(open(
        "/home/z/my-project/data/processed/esco_snapshot.json",
        encoding="utf-8"))
    esco_labels = snap["labels"]
    n_add = n_dom = 0
    label_to_id = {}
    for term, label in CURATED.items():
        aid = "local:" + label.lower().replace(" ", "-")
        if aid not in anchors:
            anchors[aid] = {"label": label, "source": "curated",
                             "kind": "software_product"}
        if term not in labels and term not in label_to_id:
            label_to_id[term] = aid
            n_add += 1
    # domain-capability anchors: compact CV form -> local anchor + ESCO broader
    dom_linked = 0
    for term, (label, esco_broader) in DOMAIN.items():
        aid = "local:" + label.lower().replace(" ", "-")
        if aid not in anchors:
            anchors[aid] = {"label": label, "source": "curated",
                             "kind": "capability"}
        uri = esco_labels.get(esco_broader) if esco_broader else None
        if uri:
            anchors[aid]["broader"] = uri
            dom_linked += 1
        if term not in labels and term not in label_to_id:
            label_to_id[term] = aid
            n_dom += 1
    # link curated software-product anchors to their ESCO broader concepts
    product_broader = {
        "Excel": "use spreadsheets software",
        "Google Sheets": "use spreadsheets software",
        "Microsoft PowerPoint": "use presentation software",
        "Microsoft Office": "use office systems",
    }
    linked = 0
    for label, esco_term in product_broader.items():
        aid = "local:" + label.lower().replace(" ", "-")
        uri = esco_labels.get(esco_term)
        if aid in anchors and uri:
            anchors[aid]["broader"] = uri
            linked += 1
    for term, aid in label_to_id.items():
        labels[term] = aid
    d["counts"]["curated_aliases"] = n_add
    d["counts"]["curated_domain"] = n_dom
    d["counts"]["curated_domain_linked"] = dom_linked
    d["counts"]["curated_linked_to_esco"] = linked
    json.dump(d, open(ANCHORS, "w", encoding="utf-8"),
              ensure_ascii=False, separators=(",", ":"))
    print(f"software products: {n_add} entries; domain capabilities: {n_dom} "
          f"(linked {dom_linked}); product links: {linked}")
    for probe in ["excel", "quality control", "preventive maintenance",
                  "data entry", "troubleshooting", "teamwork", "hvac",
                  "qa qc", "trouble shooting"]:
        print(f"probe {probe!r:24} -> {labels.get(probe)}")


if __name__ == "__main__":
    main()
