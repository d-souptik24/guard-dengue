<div align="center">

# GuardDengue

**Clinical safety guardrails for evidence-grounded dengue health awareness.**

[![Status: Academic Prototype](https://img.shields.io/badge/Status-Academic_Prototype-2563EB?style=flat-square)](https://github.com/d-souptik24/guard-dengue)
[![Stack](https://img.shields.io/badge/Stack-React_19_•_FastAPI_•_LangGraph-059669?style=flat-square)](https://github.com/d-souptik24/guard-dengue)
[![Retrieval](https://img.shields.io/badge/Retrieval-Qdrant_%26_SQLite-DC2626?style=flat-square)](https://qdrant.tech/)
[![License: MIT](https://img.shields.io/badge/License-MIT-64748B?style=flat-square)](LICENSE)

<br />

Academic project, A.K.C.S.I.T, University of Calcutta  
*Proposed for the Department of Health & Family Welfare, Government of West Bengal*

</div>

---

## Why GuardDengue Exists

During monsoon outbreaks across West Bengal, hospital triage desks face heavy queues. Patients and families routinely turn to search engines and conversational chatbots for quick guidance.

Standard language models are trained to produce fluent, reassuring answers. In acute dengue care, that helpful persona can be lethal:

| Scenario | Standard LLM Failure | Clinical Reality |
| :--- | :--- | :--- |
| **Fever drops on Day 4** | Tells the patient they are recovering. | Fever drop marks **defervescence** (Days 3–7), the critical window when capillary leak syndrome, hemorrhage, and shock occur. |
| **Headache & joint aches** | Suggests ibuprofen, aspirin, or Combiflam. | NSAIDs impair platelet aggregation and cause gastrointestinal mucosal bleeding in thrombocytopenic patients. |
| **Child with high fever** | Tries to calculate weight-based paracetamol milligrams. | Dosage calculations for pediatric febrile illness require clinical oversight to prevent hepatic toxicity. |

GuardDengue keeps a strict boundary: **it provides verified dengue awareness, never personal diagnosis, prescriptions, or dosage calculation.** Rather than letting a language model improvise on high-risk symptoms or unfamiliar drug brands, it isolates emergencies and medication checks into deterministic clinical rules before any text generation runs.

---

## Architecture Flow

Every user message passes through deterministic safety screening before any language model is called:

```mermaid
flowchart TD
    Q["Citizen Query (English / Bengali)"] --> S["Clinical Screener (<20 ms)"]
    S -->|"Red-flag warning sign"| U["Emergency Card: Dial 108 / 102 (Bypasses LLM)"]
    S -->|"NSAID / Indian FDC / Unknown remedy"| M["Rule-Based Medication Reply (Bypasses LLM)"]
    S -->|"Out of scope"| A1["Safe Refusal + State Helpline"]
    S -->|"Dengue education"| R["Qdrant + SQLite Search (WHO 2025; NCVBDC quarantined)"]
    R -->|"No approved match"| A1
    R -->|"Top excerpts"| D["Bilingual SLM Draft"]
    D --> V["Post-Generation Claim Audit"]
    V -->|"Pass"| P["Verified Answer + Citations"]
    V -->|"Reject"| A1
```

### Key Engineering Decisions

- **Bypasses Generation on Emergencies:** Warning signs such as persistent vomiting, severe abdominal pain, bleeding gums, or cold extremities skip the language model completely. The interface shows hospital escalation steps immediately with one-tap dialing to **108 / 102 Ambulance Dispatch**.
- **Catches Indian Painkiller Combinations:** Painkiller questions trigger rule-based clinical templates covering single NSAIDs, Indian fixed-dose combinations (Combiflam, Flexon, Zerodol-P, Meftal-Spas), uncataloged or herbal remedies, and a reminder never to stop doctor-prescribed daily medicines on your own.
- **Checks Claims Before Publishing:** Language models can sound confident even while getting clinical details wrong. GuardDengue drafts answers from retrieved WHO 2025 passages and runs a claim audit before showing the reply.
- **Built for Bilingual Access & Transparency:** Works in English and Bengali with GIGW 3.0 high-contrast accessibility controls, plus a live **Observability** panel showing which safety rules, pipeline steps, and WHO sources produced each answer.

---

## Safety Rails Matrix

| Case | System Behavior | Clinical Rationale |
| :--- | :--- | :--- |
| **Defervescence Window** | Flags plasma leakage risks; highlights emergency signs if temperature falls suddenly. | Fever drop between Days 3–7 is when severe complications peak. |
| **Fever & Pain Relief** | Flags NSAIDs and Indian combination brands (such as Combiflam and Zerodol-P); highlights safer paracetamol limits. | NSAIDs damage gastric mucosa and inhibit platelet function. |
| **Chronic Prescriptions** | Reminds patients taking daily medications never to stop them on their own. | Unsupervised cessation of cardiovascular or endocrine drugs creates acute danger. |
| **Diagnostic Windows** | Explains NS1 Antigen testing (Days 1–5) versus IgM/IgG Antibody testing (post Day 5). | Requesting tests outside their diagnostic window yields misleading negative results. |
| **Pediatric Questions** | Shares general pediatric fever advice; refuses to compute exact home milligram doses. | Pediatric dosage calculation requires clinician confirmation. |
| **Home Remedies** | Notes that papaya leaf and herbal extracts lack RCT evidence and cannot replace hydration. | Unproven remedies delay oral rehydration salts (ORS) or hospital fluid therapy. |

---

## Clinical Evidence Grounding

GuardDengue's verification rules draw directly from two published healthcare AI studies:

- **RAG Vulnerabilities in Clinical Contexts:**  
  *Amugongo et al., PLOS Digital Health (2025)* — [doi.org/10.1371/journal.pdig.0000877](https://doi.org/10.1371/journal.pdig.0000877)  
  *Shows why unstructured generative search without hard clinical bypasses routinely fabricates medical claims.*

- **Hallucination Taxonomy in Healthcare AI:**  
  *Basu & Huynh, BMC Health Services Research (2026)* — [doi.org/10.1186/s12913-026-14851-1](https://doi.org/10.1186/s12913-026-14851-1)  
  *Defines the three conflict checks (input, context, and fact) we run before publishing any generated reply.*

### Knowledge Base & Quarantine Policy
Right now, answers come strictly from reviewed **WHO 2025** clinical guidelines (`425` verified sections). Indian **NCVBDC** sections (`189`) and `3` complex figures are held back until clinicians finish reviewing them—so if someone asks for unverified national protocols, GuardDengue tells them the source is not yet approved rather than guessing.

<details>
<summary>View the 13 covered clinical topic areas</summary>

1. Dengue viral biology and serotypes (DENV 1–4)
2. Vector transmission patterns (*Aedes aegypti* and *Aedes albopictus*)
3. Classical symptom presentation and fever differentiation
4. Larval control and household prevention
5. Oral fluid hydration and electrolyte replenishment
6. Warning signs during the defervescence transition
7. Phased diagnostic testing protocols (NS1 vs. IgM/IgG)
8. Evidence appraisal of folk remedies and misconceptions
9. Pediatric vigilance criteria
10. Pregnancy considerations and plasma volume changes
11. Analgesic safety and NSAID risks
12. Public health outbreak advisory routing
13. Inpatient hospitalization and referral indicators

</details>

---

## Emergency Contacts & Advisory

> **Civic Health Advisory:** GuardDengue is an academic prototype built for public awareness. It does not provide clinical diagnoses, individualized treatment plans, or drug prescriptions.
>
> If you or someone around you experiences red-flag symptoms (persistent vomiting, severe stomach pain, mucosal bleeding, difficulty breathing, or cold extremities):
> - **Emergency Ambulance Dispatch:** Call **`108`** or **`102`**
> - **West Bengal Health Helpline (Swasthya Bhawan):** Call **`1800-313-444-222`**

---

## For Developers & Reviewers

<details>
<summary>Local setup and test commands (Node.js 20+, Python 3.11–3.12)</summary>

```bash
# 1. Clone
git clone https://github.com/d-souptik24/guard-dengue.git
cd guard-dengue

# 2. Frontend (http://localhost:5173) — run `npm run build` to bundle into backend/static/
cd frontend
npm install
npm run dev

# 3. Backend (http://localhost:8000)
cd ../backend
python -m venv .venv
.\.venv\Scripts\activate      # Windows (use `source .venv/bin/activate` on Linux/macOS)
pip install -r requirements.txt
cp .env.example .env         # Optional; defaults to local stores and SLM_PROVIDER=mock
uvicorn app.main:app --reload --port 8000

# 4. Run test suite (from repository root)
backend/.venv/Scripts/pytest.exe backend/tests/ -q
```

</details>

---

## Academic Context & Team

Built at **A. K. Choudhury School of Information Technology (A.K.C.S.I.T.), University of Calcutta**, and proposed for the **Department of Health & Family Welfare, Government of West Bengal**.

- **Faculty Supervisor:** Prof. (Dr.) Amlan Chakraborty *(Director & Professor, A.K.C.S.I.T.)*
- **Research Mentors:** Dr. Wazib *(LLM/SLM & RAG Architecture)* · Dr. Jhilam *(Health Data Analytics & Clinical Evaluation)*
- **Student Researchers (B.Tech IT):** [Souptik Dutta](https://github.com/d-souptik24) (`@d-souptik24`) · [Ayan Chakraborty](https://github.com/Ayan-chakraborty255) (`@Ayan-chakraborty255`) · [Rupchand Naiya](https://github.com/usergithubrup) (`@usergithubrup`) · [Swarnajit Paul](https://github.com/swarnajit006) (`@swarnajit006`)

---

<div align="center">
  <sub>Built at A.K.C.S.I.T., University of Calcutta for dengue health awareness in West Bengal.</sub>
</div>
