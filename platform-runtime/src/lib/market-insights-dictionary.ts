export interface MarketInsight {
    demandDrivers: string[];
    growthAreas: string[];
    negotiationTips: string[];
    summary: string;
}

export const MARKET_INSIGHTS_DICTIONARY: Record<string, MarketInsight> = {
    frontend_engineer: {
        demandDrivers: ["Digital Transformation", "Rich User Experiences", "Mobile-First Web"],
        growthAreas: ["React/Next.js", "Performance Optimization", "Web Vitals", "Accessibility"],
        negotiationTips: [
            "Highlight your experience with modern frameworks (React/Next.js)",
            "Showcase portfolio projects with high performance scores",
            "Discuss your understanding of UI/UX handoff processes"
        ],
        summary: "The demand for Frontend Engineers in Egypt is surging as companies transition to modern JavaScript stacks. Focus on performance and responsive design."
    },
    react_developer: {
        demandDrivers: ["SaaS Growth", "Startup Ecosystem", "Legacy Migration to React"],
        growthAreas: ["Server Components", "State Management (Zustand/Redux)", "Tailwind CSS"],
        negotiationTips: [
            "Emphasize your ability to build reusable component libraries",
            "Showcase complex state management solutions you've implemented",
            "Mention experience with Unit/Integration testing (Jest/Cypress)"
        ],
        summary: "React remains the dominant frontend library in Egypt. Developers with Next.js experience are seeing a 15-20% salary premium."
    },
    backend_engineer: {
        demandDrivers: ["Microservices Adoption", "API-First Architecture", "Cloud Migration"],
        growthAreas: ["Node.js/Go", "Distributed Systems", "SQL/NoSQL Optimization", "Serverless"],
        negotiationTips: [
            "Demonstrate your ability to design scalable API architectures",
            "Discuss experience with system monitoring and debugging",
            "Showcase database optimization techniques that reduced latency"
        ],
        summary: "Backend roles are critical for Egypt's growing fintech and logistics sectors. Scalability and security are the top priorities for employers."
    },
    backend_node_developer: {
        demandDrivers: ["Real-time Applications", "Server-side Automation", "Lightweight APIs"],
        growthAreas: ["NestJS", "TypeScript", "Event-driven Architecture", "Redis Caching"],
        negotiationTips: [
            "Highlight experience with NestJS or Express for production apps",
            "Discuss your proficiency in TypeScript for safer backend code",
            "Showcase experience with message brokers like RabbitMQ or Kafka"
        ],
        summary: "Node.js is highly popular in Egypt due to its speed and developer community. NestJS is becoming a required skill for senior roles."
    },
    full_stack_engineer: {
        demandDrivers: ["Agile Development", "Product-Centric Teams", "MVP Rapid Buildouts"],
        growthAreas: ["MERN/T3 Stack", "Full-stack Frameworks (Next.js/Remix)", "Cloud Deployment"],
        negotiationTips: [
            "Highlight your ability to own features from UI to Database",
            "Discuss your understanding of both client-side and server-side performance",
            "Showcase end-to-end projects you've delivered solo or in small teams"
        ],
        summary: "Full Stack Engineers are the most sought-after profile for startups in Egypt, offering high flexibility and ownership."
    },
    mern_fullstack: {
        demandDrivers: ["JavaScript Ecosystem Dominance", "Fast Prototyping", "Full-stack Consistency"],
        growthAreas: ["MongoDB Aggregations", "Socket.io for Real-time", "Cloud Hosting (Vercel/AWS)"],
        negotiationTips: [
            "Showcase your ability to design schemas in MongoDB",
            "Discuss experience with JWT authentication and secure session management",
            "Mention your proficiency in building responsive UIs that integrate with REST/GraphQL"
        ],
        summary: "The MERN stack is a staple for the Egyptian tech scene. Deep knowledge of the entire stack is a key differentiator."
    },
    mobile_engineer: {
        demandDrivers: ["Mobile-First Egypt", "App-Based Services", "Cross-Platform Growth"],
        growthAreas: ["Flutter/React Native", "Native iOS/Android", "Mobile DevOps"],
        negotiationTips: [
            "Showcase apps published on the App Store/Play Store",
            "Discuss experience with offline storage and synchronization",
            "Highlight your ability to optimize app performance and battery usage"
        ],
        summary: "With Egypt's high mobile penetration, mobile engineers are essential. Cross-platform expertise is currently in highest demand."
    },
    flutter_developer: {
        demandDrivers: ["Single Codebase Efficiency", "High-Fidelity UIs", "Fast Time-to-Market"],
        growthAreas: ["State Management (Riverpod/Bloc)", "Custom Paintings", "Native Integration"],
        negotiationTips: [
            "Showcase complex animations or custom UI components you've built",
            "Discuss your strategy for handling state in large-scale Flutter apps",
            "Mention experience with CI/CD for mobile (Codemagic/Bitrise)"
        ],
        summary: "Flutter has seen massive adoption in Egypt due to its efficiency. Senior developers with architectural knowledge are highly prized."
    },
    data_analyst: {
        demandDrivers: ["Data-Driven Decision Making", "Business Intelligence Growth", "Operational Efficiency"],
        growthAreas: ["SQL", "Power BI/Tableau", "Python for Data Analysis", "Predictive Analytics"],
        negotiationTips: [
            "Showcase dashboards that led to specific business improvements",
            "Discuss your ability to translate complex data into actionable insights",
            "Mention experience with data cleaning and ETL processes"
        ],
        summary: "Data Analysts are becoming vital as Egyptian companies move beyond basic reporting to advanced business intelligence."
    },
    bi_analyst: {
        demandDrivers: ["Executive Reporting", "Market Analysis", "Strategic Planning"],
        growthAreas: ["DAX/Power Query", "Advanced SQL", "Data Storytelling"],
        negotiationTips: [
            "Highlight your ability to work with non-technical stakeholders",
            "Discuss experience in building automated reporting systems",
            "Showcase how your BI solutions influenced company strategy"
        ],
        summary: "The BI field in Egypt is shifting towards self-service analytics. Proficiency in Power BI and SQL is the current gold standard."
    },
    data_scientist: {
        demandDrivers: ["Big Data Maturity", "Personalization Engines", "Risk Assessment"],
        growthAreas: ["Machine Learning", "Statistical Modeling", "Python/R", "Big Data Tools"],
        negotiationTips: [
            "Discuss specific ML models you've deployed to production",
            "Showcase your ability to handle large, unstructured datasets",
            "Mention experience with A/B testing and experimentation frameworks"
        ],
        summary: "Data Science roles are maturing in Egypt, with a focus on delivering measurable ROI through predictive modeling."
    },
    data_scientist_key: { // Alias for canonical keys
        demandDrivers: ["Big Data Maturity", "Personalization Engines", "Risk Assessment"],
        growthAreas: ["Machine Learning", "Statistical Modeling", "Python/R", "Big Data Tools"],
        negotiationTips: ["Discuss specific ML models you've deployed to production"],
        summary: "Data Science roles are maturing in Egypt, with a focus on delivering measurable ROI through predictive modeling."
    },
    ai_engineer: {
        demandDrivers: ["Generative AI Explosion", "Automation Initiatives", "Natural Language Processing"],
        growthAreas: ["LLMs/RAG", "Prompt Engineering", "Computer Vision", "Model Fine-tuning"],
        negotiationTips: [
            "Discuss your experience with LLM integration and optimization",
            "Showcase projects involving RAG or autonomous agents",
            "Mention your understanding of AI ethics and bias mitigation"
        ],
        summary: "AI Engineering is the fastest-growing niche in Egypt. Developers who can bridge the gap between AI research and production are rare."
    },
    genai_engineer: {
        demandDrivers: ["Enterprise AI Chatbots", "Content Automation", "Coding Assistants"],
        growthAreas: ["LangChain/LlamaIndex", "Vector Databases", "Prompt Tuning"],
        negotiationTips: [
            "Showcase complex RAG pipelines you've built and optimized",
            "Discuss strategies for reducing LLM hallucinations and latency",
            "Mention experience with open-source models (Llama, Mistral)"
        ],
        summary: "Generative AI is transforming the Egyptian tech landscape. Specializing in RAG and prompt engineering provides a significant edge."
    },
    machine_learning_engineer: {
        demandDrivers: ["Productionizing ML Models", "Scalable Inference", "Automated Monitoring"],
        growthAreas: ["MLOps", "Model Quantization", "Deep Learning Frameworks"],
        negotiationTips: [
            "Discuss your experience with MLOps pipelines (MLflow/Kubeflow)",
            "Showcase how you've optimized models for production performance",
            "Mention proficiency with PyTorch or TensorFlow in large-scale settings"
        ],
        summary: "ML Engineers in Egypt are increasingly focused on the infrastructure and deployment side ('MLOps'), ensuring models deliver value at scale."
    },
    ml_engineer: {
        demandDrivers: ["Productionizing ML Models", "Scalable Inference", "Automated Monitoring"],
        growthAreas: ["MLOps", "Model Quantization", "Deep Learning Frameworks"],
        negotiationTips: ["Discuss your experience with MLOps pipelines"],
        summary: "ML Engineers in Egypt are increasingly focused on the infrastructure and deployment side."
    },
    qa_engineer: {
        demandDrivers: ["Continuous Integration", "Quality-First Culture", "Complex Software Systems"],
        growthAreas: ["Test Automation", "Performance Testing", "API Testing", "Security Testing"],
        negotiationTips: [
            "Highlight your ability to build complete automation frameworks",
            "Discuss your experience with CI/CD integration",
            "Showcase how you've reduced release regression time"
        ],
        summary: "QA is shifting from manual to automated in Egypt. Engineers who can code their own tests are seeing significant demand."
    },
    automation_qa: {
        demandDrivers: ["Fast Release Cycles", "Agile Testing", "Software Reliability"],
        growthAreas: ["Cypress/Playwright", "Appium for Mobile", "JMeter for Load"],
        negotiationTips: [
            "Showcase automation scripts that improved test coverage",
            "Discuss strategies for flakiness reduction in UI tests",
            "Mention experience with non-functional testing (Load, Security)"
        ],
        summary: "Automation QA is a high-demand niche. Proficiency in JavaScript-based testing tools like Playwright is a major plus."
    },
    devops_engineer: {
        demandDrivers: ["Cloud-Native Adoption", "Scalability Requirements", "Site Reliability"],
        growthAreas: ["Kubernetes", "Infrastructure as Code (Terraform)", "CI/CD", "Observability"],
        negotiationTips: [
            "Discuss your experience with cloud cost optimization",
            "Showcase complex CI/CD pipelines you've designed",
            "Highlight your ability to manage production incidents and post-mortems"
        ],
        summary: "DevOps is critical for Egypt's mature tech companies. Automation and infrastructure reliability are the key drivers."
    },
    product_manager: {
        demandDrivers: ["Product-Led Growth", "User-Centric Design", "Strategic Alignment"],
        growthAreas: ["Agile/Scrum", "Data Analytics for PMs", "Stakeholder Management"],
        negotiationTips: [
            "Showcase product roadmaps that led to successful launches",
            "Discuss your ability to balance business goals with user needs",
            "Mention experience with product discovery and user testing"
        ],
        summary: "Product Management is a growing field in Egypt, with a focus on bridging the gap between business and technology."
    },
    ui_ux_designer: {
        demandDrivers: ["Brand Differentiation", "User Retention", "Accessibility Standards"],
        growthAreas: ["Design Systems", "User Research", "Interaction Design", "Prototyping"],
        negotiationTips: [
            "Showcase a strong portfolio with clear case studies",
            "Discuss your process for user research and testing",
            "Mention your proficiency in building and maintaining design systems"
        ],
        summary: "UI/UX Designers are essential for creating products that stand out in the competitive Egyptian market."
    },
    product_designer: {
        demandDrivers: ["End-to-End Product Design", "Problem Solving", "Iterative Design"],
        growthAreas: ["Advanced Figma", "UX Strategy", "Business Logic in Design"],
        negotiationTips: [
            "Highlight your ability to think beyond visuals to solve business problems",
            "Discuss how you've used data to inform design decisions",
            "Showcase experience with handoff and collaboration with engineers"
        ],
        summary: "Product Designers in Egypt are increasingly expected to handle both UX research and high-fidelity UI work."
    },
    technical_recruiter: {
        demandDrivers: ["Tech Talent War", "Specialized Sourcing", "Employer Branding"],
        growthAreas: ["Technical Screening", "ATS Mastery", "Data-Driven Recruiting"],
        negotiationTips: [
            "Showcase your ability to source rare technical profiles",
            "Discuss your understanding of the Egyptian tech landscape",
            "Mention experience in improving the candidate experience and hire-to-offer ratio"
        ],
        summary: "Technical Recruiters are the frontline of Egypt's tech growth, finding the talent that builds the future."
    },
    talent_acquisition: {
        demandDrivers: ["Scaling Organizations", "Culture Building", "Strategic Hiring"],
        growthAreas: ["Sourcing Strategies", "Diversity & Inclusion", "Recruitment Analytics"],
        negotiationTips: [
            "Highlight your experience in scaling teams rapidly",
            "Discuss your approach to finding and attracting top-tier talent",
            "Mention your proficiency in using recruiting data to drive decisions"
        ],
        summary: "Talent Acquisition specialists are becoming more strategic in Egypt, focusing on long-term growth and cultural fit."
    },
    hr_operations_specialist: {
        demandDrivers: ["Compliance and Policy", "Employee Experience", "Process Automation"],
        growthAreas: ["HR Information Systems (HRIS)", "Payroll Administration", "Labor Law"],
        negotiationTips: [
            "Showcase your ability to streamline HR processes",
            "Discuss your knowledge of Egyptian labor law and compliance",
            "Mention experience in managing employee records and payroll accurately"
        ],
        summary: "HR Operations are the backbone of stable companies in Egypt, ensuring that employee needs and legal requirements are met."
    },
    sales_development_representative: {
        demandDrivers: ["Inbound/Outbound Growth", "Pipeline Generation", "Market Expansion"],
        growthAreas: ["Cold Calling/Emailing", "CRM Proficiency (Salesforce/HubSpot)", "Lead Qualification"],
        negotiationTips: [
            "Showcase your track record of meeting and exceeding sales quotas",
            "Discuss your ability to identify and qualify high-value leads",
            "Mention your persistence and resilience in a sales environment"
        ],
        summary: "SDRs are vital for driving revenue in Egypt's B2B sector, acting as the bridge between marketing and sales."
    },
    b2b_sales: {
        demandDrivers: ["Enterprise Solutions", "Complex Sales Cycles", "Strategic Partnerships"],
        growthAreas: ["Solution Selling", "Relationship Management", "Negotiation Skills"],
        negotiationTips: [
            "Showcase your success in closing large-scale deals",
            "Discuss your ability to navigate complex organizational structures",
            "Mention your experience in building long-term client relationships"
        ],
        summary: "B2B Sales in Egypt requires a consultative approach and the ability to build trust with enterprise clients."
    },
    financial_analyst: {
        demandDrivers: ["Financial Planning", "Cost Control", "Investment Analysis"],
        growthAreas: ["Advanced Excel", "Financial Modeling", "Budgeting & Forecasting"],
        negotiationTips: [
            "Showcase your ability to analyze financial data to drive business decisions",
            "Discuss your experience in preparing accurate financial reports",
            "Mention your proficiency in using financial software and tools"
        ],
        summary: "Financial Analysts are becoming increasingly important for Egyptian companies to manage their finances effectively in a dynamic economy."
    },
    general: {
        demandDrivers: ["Digital Transformation", "Remote Work Adoption", "Tech Startup Growth"],
        growthAreas: ["Cloud Computing", "Cybersecurity", "Data Analytics", "AI Integration"],
        negotiationTips: [
            "Highlight your adaptability and willingness to learn new technologies",
            "Discuss your problem-solving skills and ability to work in a team",
            "Showcase your past projects and the impact they had"
        ],
        summary: "The Egyptian tech market is evolving rapidly. Staying curious and building a diverse skill set is key to long-term success."
    }
};

export function getMarketInsight(roleKey: string): MarketInsight {
    const normalized = roleKey.toLowerCase().replace(/\s+/g, '_');
    return MARKET_INSIGHTS_DICTIONARY[normalized] || MARKET_INSIGHTS_DICTIONARY.general;
}
