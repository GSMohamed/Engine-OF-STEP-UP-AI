export type SkillOntologyEntry = {
    canonical: string;
    aliases: string[];
};

// ─────────────────────────────────────────────────────────────────────────────
// Merged Skill Ontology — ESCO (European Skills, Competences, qualifications
// and Occupations) + locally curated Arabic aliases.
//
// Source: https://ec.europa.eu/esco/api
// ─────────────────────────────────────────────────────────────────────────────

const ONTOLOGY: SkillOntologyEntry[] = [
    // ── Programming Languages ────────────────────────────────────────────────
    { canonical: 'python', aliases: ['python', 'py', 'python3', 'بايثون'] },
    { canonical: 'javascript', aliases: ['javascript', 'js', 'ecmascript', 'es6', 'es2015', 'جافا سكريبت'] },
    { canonical: 'typescript', aliases: ['typescript', 'ts', 'تايب سكريبت'] },
    { canonical: 'java', aliases: ['java', 'jdk', 'jvm', 'جافا'] },
    { canonical: 'c#', aliases: ['c#', 'c sharp', 'csharp', 'سي شارب'] },
    { canonical: 'c++', aliases: ['c++', 'cpp', 'سي بلس بلس'] },
    { canonical: 'c', aliases: ['c language', 'c programming', 'سي'] },
    { canonical: 'go', aliases: ['go', 'golang', 'جو'] },
    { canonical: 'rust', aliases: ['rust', 'rustlang', 'رست'] },
    { canonical: 'ruby', aliases: ['ruby', 'rb', 'روبي'] },
    { canonical: 'php', aliases: ['php', 'php8', 'بي اتش بي'] },
    { canonical: 'swift', aliases: ['swift', 'سويفت'] },
    { canonical: 'kotlin', aliases: ['kotlin', 'kt', 'كوتلن'] },
    { canonical: 'scala', aliases: ['scala', 'سكالا'] },
    { canonical: 'r', aliases: ['r', 'r language', 'rlang', 'آر'] },
    { canonical: 'matlab', aliases: ['matlab', 'ماتلاب'] },
    { canonical: 'perl', aliases: ['perl', 'بيرل'] },
    { canonical: 'haskell', aliases: ['haskell', 'هاسكل'] },
    { canonical: 'lua', aliases: ['lua', 'لوا'] },
    { canonical: 'dart', aliases: ['dart', 'دارت'] },
    { canonical: 'objective-c', aliases: ['objective-c', 'objc', 'objective c'] },
    { canonical: 'shell scripting', aliases: ['bash', 'shell', 'sh', 'zsh', 'powershell', 'shell scripting', 'سكريبتنج'] },
    { canonical: 'sql', aliases: ['sql', 'structured query language', 'postgresql', 'postgres', 'mysql', 'mssql', 'sql server', 'sqlite', 'plsql', 'tsql', 'تي سى كيو ال'] },
    { canonical: 'html', aliases: ['html', 'html5', 'اتش تي ام ال'] },
    { canonical: 'css', aliases: ['css', 'css3', 'sass', 'scss', 'less', 'سي اس اس'] },
    { canonical: 'groovy', aliases: ['groovy', 'غروفي'] },
    { canonical: 'elixir', aliases: ['elixir', 'اليكسير'] },
    { canonical: 'clojure', aliases: ['clojure', 'clj'] },
    { canonical: 'erlang', aliases: ['erlang'] },
    { canonical: 'cobol', aliases: ['cobol'] },
    { canonical: 'fortran', aliases: ['fortran'] },
    { canonical: 'assembly', aliases: ['assembly', 'asm'] },
    { canonical: 'vba', aliases: ['vba', 'visual basic', 'vb.net', 'فيجوال بيسك'] },
    { canonical: 'sas', aliases: ['sas', 'sas language'] },
    { canonical: 'abap', aliases: ['abap', 'sap abap'] },

    // ── Frontend Frameworks & Libraries ──────────────────────────────────────
    { canonical: 'react', aliases: ['react', 'reactjs', 'react.js', 'رياكت'] },
    { canonical: 'angular', aliases: ['angular', 'angularjs', 'angular.js', 'انجولار'] },
    { canonical: 'vue.js', aliases: ['vue', 'vuejs', 'vue.js', 'vue 3', 'فيو'] },
    { canonical: 'svelte', aliases: ['svelte', 'sveltekit'] },
    { canonical: 'next.js', aliases: ['next', 'nextjs', 'next.js', 'نكست'] },
    { canonical: 'nuxt.js', aliases: ['nuxt', 'nuxtjs', 'nuxt.js'] },
    { canonical: 'gatsby', aliases: ['gatsby', 'gatsbyjs'] },
    { canonical: 'remix', aliases: ['remix', 'remix run'] },
    { canonical: 'jquery', aliases: ['jquery', 'جي كويري'] },
    { canonical: 'bootstrap', aliases: ['bootstrap', 'بوتستراب'] },
    { canonical: 'tailwindcss', aliases: ['tailwind', 'tailwindcss', 'tailwind css', 'تيلويند'] },
    { canonical: 'material ui', aliases: ['material ui', 'mui', 'material design'] },

    // ── Backend Frameworks ───────────────────────────────────────────────────
    { canonical: 'node.js', aliases: ['node', 'nodejs', 'node.js', 'نود'] },
    { canonical: 'express.js', aliases: ['express', 'expressjs', 'express.js'] },
    { canonical: 'django', aliases: ['django', 'جانغو'] },
    { canonical: 'flask', aliases: ['flask', 'فلاسك'] },
    { canonical: 'fastapi', aliases: ['fastapi', 'fast api'] },
    { canonical: 'spring', aliases: ['spring', 'spring boot', 'springboot', 'سبرنج'] },
    { canonical: 'asp.net', aliases: ['asp.net', 'asp', '.net', 'dotnet', 'اي اس بي'] },
    { canonical: 'ruby on rails', aliases: ['rails', 'ruby on rails', 'ror'] },
    { canonical: 'laravel', aliases: ['laravel', 'لارافل'] },
    { canonical: 'nestjs', aliases: ['nestjs', 'nest.js', 'nest'] },
    { canonical: 'graphql', aliases: ['graphql', 'gql', 'جراف كيو ال'] },
    { canonical: 'rest api', aliases: ['rest', 'rest api', 'restful', 'restful api'] },
    { canonical: 'grpc', aliases: ['grpc', 'protobuf'] },

    // ── Mobile Development ──────────────────────────────────────────────────
    { canonical: 'react native', aliases: ['react native', 'rn', 'رياكت نيتف'] },
    { canonical: 'flutter', aliases: ['flutter', 'فلاتر'] },
    { canonical: 'android development', aliases: ['android', 'android development', 'اندرويد'] },
    { canonical: 'ios development', aliases: ['ios', 'ios development', 'اي او اس'] },
    { canonical: 'xamarin', aliases: ['xamarin', 'زامارن'] },
    { canonical: 'ionic', aliases: ['ionic', 'ايونك'] },

    // ── Databases ───────────────────────────────────────────────────────────
    { canonical: 'mongodb', aliases: ['mongodb', 'mongo', 'مونجو'] },
    { canonical: 'redis', aliases: ['redis', 'ريدس'] },
    { canonical: 'elasticsearch', aliases: ['elasticsearch', 'elastic', 'elk'] },
    { canonical: 'cassandra', aliases: ['cassandra', 'كاساندرا'] },
    { canonical: 'dynamodb', aliases: ['dynamodb', 'dynamo'] },
    { canonical: 'neo4j', aliases: ['neo4j', 'graph database'] },
    { canonical: 'oracle database', aliases: ['oracle', 'oracle db', 'oracle database', 'اوراكل'] },
    { canonical: 'firebase', aliases: ['firebase', 'firestore', 'فايربيز'] },
    { canonical: 'supabase', aliases: ['supabase', 'سوبابيز'] },
    { canonical: 'data warehouse', aliases: ['data warehouse', 'dw', 'dwh', 'data warehousing', 'مستودع بيانات'] },

    // ── Cloud & Infrastructure ──────────────────────────────────────────────
    { canonical: 'aws', aliases: ['aws', 'amazon web services', 'امازون'] },
    { canonical: 'azure', aliases: ['azure', 'microsoft azure', 'ازور'] },
    { canonical: 'gcp', aliases: ['gcp', 'google cloud', 'google cloud platform', 'جوجل كلاود'] },
    { canonical: 'docker', aliases: ['docker', 'containerization', 'دوكر'] },
    { canonical: 'kubernetes', aliases: ['kubernetes', 'k8s', 'كوبيرنيتس'] },
    { canonical: 'terraform', aliases: ['terraform', 'iac', 'infrastructure as code', 'تيرافورم'] },
    { canonical: 'ansible', aliases: ['ansible', 'انسيبل'] },
    { canonical: 'jenkins', aliases: ['jenkins', 'جينكنز'] },
    { canonical: 'github actions', aliases: ['github actions', 'gh actions'] },
    { canonical: 'gitlab ci', aliases: ['gitlab ci', 'gitlab ci/cd', 'gitlab'] },
    { canonical: 'linux', aliases: ['linux', 'ubuntu', 'centos', 'redhat', 'debian', 'لينكس'] },
    { canonical: 'nginx', aliases: ['nginx', 'انجنكس'] },
    { canonical: 'serverless', aliases: ['serverless', 'lambda', 'cloud functions'] },

    // ── DevOps & Tools ──────────────────────────────────────────────────────
    { canonical: 'git', aliases: ['git', 'github', 'gitlab', 'bitbucket', 'version control', 'جيت'] },
    { canonical: 'ci/cd', aliases: ['ci/cd', 'ci cd', 'continuous integration', 'continuous deployment', 'continuous delivery'] },
    { canonical: 'agile', aliases: ['agile', 'agile methodology', 'agile project management', 'اجايل'] },
    { canonical: 'scrum', aliases: ['scrum', 'scrum master', 'سكرم'] },
    { canonical: 'kanban', aliases: ['kanban', 'كانبان'] },
    { canonical: 'jira', aliases: ['jira', 'atlassian jira', 'جيرا'] },
    { canonical: 'devops', aliases: ['devops', 'dev ops', 'ديف اوبس'] },
    { canonical: 'site reliability engineering', aliases: ['sre', 'site reliability engineering', 'site reliability'] },

    // ── Data & Analytics ────────────────────────────────────────────────────
    { canonical: 'data analysis', aliases: ['data analysis', 'analytics', 'insights', 'data analytics', 'eda', 'exploratory data analysis', 'تحليل بيانات', 'محلل بيانات'] },
    { canonical: 'data science', aliases: ['data science', 'data scientist', 'علم بيانات'] },
    { canonical: 'business intelligence', aliases: ['business intelligence', 'bi', 'bi analyst', 'bi developer', 'ذكاء اعمال', 'بي اي'] },
    { canonical: 'power bi', aliases: ['power bi', 'powerbi', 'داش بورد باور بى اى', 'dax', 'power query'] },
    { canonical: 'tableau', aliases: ['tableau', 'تابلوه'] },
    { canonical: 'looker', aliases: ['looker', 'looker studio', 'google data studio'] },
    { canonical: 'excel', aliases: ['excel', 'microsoft excel', 'spreadsheet', 'اكسيل'] },
    { canonical: 'google sheets', aliases: ['google sheets', 'sheets'] },
    { canonical: 'etl', aliases: ['etl', 'elt', 'data pipeline', 'pipelines', 'data integration', 'خط بيانات'] },
    { canonical: 'data modeling', aliases: ['data modeling', 'data model', 'dimensional modeling', 'star schema', 'snowflake schema', 'نمذجة بيانات'] },
    { canonical: 'data engineering', aliases: ['data engineering', 'data engineer', 'هندسة بيانات'] },
    { canonical: 'data visualization', aliases: ['data visualization', 'dataviz', 'data viz', 'تصور بيانات'] },
    { canonical: 'statistics', aliases: ['statistics', 'statistical analysis', 'probability', 'biostatistics', 'احصاء'] },
    { canonical: 'a/b testing', aliases: ['a/b testing', 'ab testing', 'experimentation', 'split testing', 'اختبار'] },
    { canonical: 'web analytics', aliases: ['web analytics', 'google analytics', 'ga4', 'تحليلات ويب'] },
    { canonical: 'big data', aliases: ['big data', 'بيانات ضخمة'] },

    // ── Big Data & Streaming ────────────────────────────────────────────────
    { canonical: 'airflow', aliases: ['airflow', 'apache airflow'] },
    { canonical: 'spark', aliases: ['spark', 'apache spark', 'pyspark'] },
    { canonical: 'hadoop', aliases: ['hadoop', 'hdfs', 'mapreduce', 'هادوب'] },
    { canonical: 'kafka', aliases: ['kafka', 'apache kafka', 'كافكا'] },
    { canonical: 'flink', aliases: ['flink', 'apache flink'] },
    { canonical: 'dbt', aliases: ['dbt', 'data build tool'] },
    { canonical: 'snowflake', aliases: ['snowflake', 'snowflake db'] },
    { canonical: 'databricks', aliases: ['databricks', 'delta lake'] },

    // ── AI / ML / Data Science ──────────────────────────────────────────────
    { canonical: 'machine learning', aliases: ['machine learning', 'ml', 'supervised learning', 'unsupervised learning', 'تعلم آلة', 'تعلم الة'] },
    { canonical: 'deep learning', aliases: ['deep learning', 'neural networks', 'neural network', 'تعلم عميق'] },
    { canonical: 'nlp', aliases: ['nlp', 'natural language processing', 'text mining', 'text analytics', 'معالجة لغة طبيعية'] },
    { canonical: 'computer vision', aliases: ['computer vision', 'cv', 'image recognition', 'object detection', 'رؤية حاسوبية'] },
    { canonical: 'genai', aliases: ['genai', 'generative ai', 'llm', 'rag', 'large language model', 'prompt engineering', 'ذكاء اصطناعي توليدي'] },
    { canonical: 'tensorflow', aliases: ['tensorflow', 'tf', 'تنسرفلو'] },
    { canonical: 'pytorch', aliases: ['pytorch', 'torch', 'باي تورش'] },
    { canonical: 'scikit-learn', aliases: ['scikit-learn', 'sklearn', 'scikit'] },
    { canonical: 'keras', aliases: ['keras', 'كيراس'] },
    { canonical: 'opencv', aliases: ['opencv', 'open cv'] },
    { canonical: 'hugging face', aliases: ['hugging face', 'huggingface', 'transformers'] },
    { canonical: 'mlops', aliases: ['mlops', 'ml ops', 'ml engineering'] },
    { canonical: 'pandas', aliases: ['pandas', 'باندز'] },
    { canonical: 'numpy', aliases: ['numpy', 'نمباي'] },
    { canonical: 'jupyter', aliases: ['jupyter', 'jupyter notebook', 'jupyterlab', 'جوبيتر'] },

    // ── Cybersecurity ───────────────────────────────────────────────────────
    { canonical: 'cybersecurity', aliases: ['cybersecurity', 'cyber security', 'information security', 'infosec', 'امن سيبراني'] },
    { canonical: 'penetration testing', aliases: ['penetration testing', 'pentest', 'pentesting', 'ethical hacking', 'اختبار اختراق'] },
    { canonical: 'network security', aliases: ['network security', 'firewall', 'ids', 'ips', 'امن شبكات'] },
    { canonical: 'soc', aliases: ['soc', 'security operations center', 'siem', 'مركز عمليات امنية'] },
    { canonical: 'compliance', aliases: ['compliance', 'gdpr', 'hipaa', 'sox', 'iso 27001', 'امتثال'] },

    // ── Design & UX ─────────────────────────────────────────────────────────
    { canonical: 'ui design', aliases: ['ui design', 'user interface', 'ui', 'تصميم واجهة'] },
    { canonical: 'ux design', aliases: ['ux design', 'user experience', 'ux', 'تجربة مستخدم'] },
    { canonical: 'figma', aliases: ['figma', 'فيجما'] },
    { canonical: 'adobe xd', aliases: ['adobe xd', 'xd'] },
    { canonical: 'sketch', aliases: ['sketch', 'سكتش'] },
    { canonical: 'photoshop', aliases: ['photoshop', 'adobe photoshop', 'فوتوشوب'] },
    { canonical: 'illustrator', aliases: ['illustrator', 'adobe illustrator', 'اليستريتور'] },
    { canonical: 'graphic design', aliases: ['graphic design', 'graphics', 'تصميم جرافيك'] },
    { canonical: 'wireframing', aliases: ['wireframing', 'wireframe', 'prototyping', 'mockup'] },

    // ── Testing & QA ────────────────────────────────────────────────────────
    { canonical: 'software testing', aliases: ['software testing', 'qa', 'quality assurance', 'test automation', 'اختبار برمجيات'] },
    { canonical: 'unit testing', aliases: ['unit testing', 'unit test', 'jest', 'mocha', 'pytest', 'junit'] },
    { canonical: 'selenium', aliases: ['selenium', 'سيلينيوم'] },
    { canonical: 'cypress', aliases: ['cypress', 'سايبرس'] },
    { canonical: 'playwright', aliases: ['playwright'] },
    { canonical: 'api testing', aliases: ['api testing', 'postman', 'api test'] },
    { canonical: 'performance testing', aliases: ['performance testing', 'load testing', 'jmeter', 'k6'] },

    // ── Project Management & Methodologies ──────────────────────────────────
    { canonical: 'project management', aliases: ['project management', 'pmp', 'prince2', 'pmi', 'ادارة مشاريع'] },
    { canonical: 'product management', aliases: ['product management', 'product manager', 'product owner', 'ادارة منتجات'] },
    { canonical: 'lean', aliases: ['lean', 'lean methodology', 'lean management', 'لين'] },
    { canonical: 'six sigma', aliases: ['six sigma', '6 sigma', 'dmaic', 'ستة سيجما'] },
    { canonical: 'waterfall', aliases: ['waterfall', 'waterfall methodology', 'ووترفول'] },
    { canonical: 'business analysis', aliases: ['business analysis', 'business analyst', 'requirements analysis', 'تحليل اعمال'] },
    { canonical: 'stakeholder management', aliases: ['stakeholder management', 'stakeholder engagement', 'ادارة اصحاب مصلحة'] },
    { canonical: 'risk management', aliases: ['risk management', 'risk assessment', 'ادارة مخاطر'] },

    // ── Soft Skills ─────────────────────────────────────────────────────────
    { canonical: 'communication', aliases: ['communication', 'presentation', 'stakeholder communication', 'public speaking', 'تواصل'] },
    { canonical: 'problem solving', aliases: ['problem solving', 'analytical thinking', 'critical thinking', 'حل مشكلات'] },
    { canonical: 'team collaboration', aliases: ['team collaboration', 'cross-functional', 'عمل جماعي'] },
    { canonical: 'leadership', aliases: ['leadership', 'team leadership', 'people management', 'قيادة'] },
    { canonical: 'time management', aliases: ['time management', 'prioritization', 'ادارة وقت'] },
    { canonical: 'adaptability', aliases: ['adaptability', 'flexibility', 'مرونة'] },
    { canonical: 'creativity', aliases: ['creativity', 'innovation', 'creative thinking', 'ابداع'] },
    { canonical: 'emotional intelligence', aliases: ['emotional intelligence', 'eq', 'empathy', 'ذكاء عاطفي'] },
    { canonical: 'negotiation', aliases: ['negotiation', 'conflict resolution', 'تفاوض'] },
    { canonical: 'mentoring', aliases: ['mentoring', 'coaching', 'training', 'توجيه'] },
    { canonical: 'attention to detail', aliases: ['attention to detail', 'detail-oriented', 'اهتمام بالتفاصيل'] },

    // ── Office & Productivity ───────────────────────────────────────────────
    { canonical: 'data entry', aliases: ['data entry', 'data input', 'ادخال بيانات'] },
    { canonical: 'microsoft office', aliases: ['microsoft office', 'ms office', 'word', 'office', 'office 365', 'اوفيس'] },
    { canonical: 'typing', aliases: ['typing', 'typing speed', 'wpm', 'سرعة كتابة'] },
    { canonical: 'google workspace', aliases: ['google workspace', 'gsuite', 'g suite', 'google docs'] },
    { canonical: 'microsoft teams', aliases: ['microsoft teams', 'teams', 'تيمز'] },
    { canonical: 'slack', aliases: ['slack', 'سلاك'] },

    // ── Languages ───────────────────────────────────────────────────────────
    { canonical: 'english', aliases: ['english', 'fluency in english', 'الانجليزية', 'لغة انجليزية'] },
    { canonical: 'arabic', aliases: ['arabic', 'العربية', 'لغة عربية'] },
    { canonical: 'french', aliases: ['french', 'الفرنسية', 'لغة فرنسية'] },
    { canonical: 'german', aliases: ['german', 'deutsch', 'الالمانية'] },
    { canonical: 'spanish', aliases: ['spanish', 'الاسبانية'] },
    { canonical: 'chinese', aliases: ['chinese', 'mandarin', 'الصينية'] },

    // ── Marketing & SEO ─────────────────────────────────────────────────────
    { canonical: 'digital marketing', aliases: ['digital marketing', 'online marketing', 'تسويق رقمي'] },
    { canonical: 'seo', aliases: ['seo', 'search engine optimization', 'تحسين محركات البحث'] },
    { canonical: 'social media marketing', aliases: ['social media marketing', 'smm', 'social media', 'تسويق عبر السوشيال ميديا'] },
    { canonical: 'content marketing', aliases: ['content marketing', 'content strategy', 'copywriting', 'تسويق محتوى'] },
    { canonical: 'google ads', aliases: ['google ads', 'adwords', 'ppc', 'sem', 'اعلانات جوجل'] },
    { canonical: 'email marketing', aliases: ['email marketing', 'mailchimp', 'تسويق بالبريد'] },

    // ── Finance & Accounting ────────────────────────────────────────────────
    { canonical: 'accounting', aliases: ['accounting', 'bookkeeping', 'محاسبة'] },
    { canonical: 'financial analysis', aliases: ['financial analysis', 'financial modeling', 'تحليل مالي'] },
    { canonical: 'erp', aliases: ['erp', 'sap', 'oracle erp', 'enterprise resource planning', 'تخطيط موارد'] },
    { canonical: 'budgeting', aliases: ['budgeting', 'budget management', 'ميزانية'] },

    // ── HR & Recruitment ────────────────────────────────────────────────────
    { canonical: 'talent acquisition', aliases: ['talent acquisition', 'recruitment', 'recruiting', 'hiring', 'استقطاب مواهب'] },
    { canonical: 'hr management', aliases: ['hr management', 'human resources', 'hr', 'ادارة موارد بشرية'] },
    { canonical: 'performance management', aliases: ['performance management', 'performance review', 'kpi', 'ادارة اداء'] },
    { canonical: 'employee engagement', aliases: ['employee engagement', 'employee relations', 'مشاركة موظفين'] },

    // ── Architecture & System Design ────────────────────────────────────────
    { canonical: 'system design', aliases: ['system design', 'systems architecture', 'software architecture', 'تصميم نظم'] },
    { canonical: 'microservices', aliases: ['microservices', 'micro services', 'service-oriented architecture', 'soa'] },
    { canonical: 'event-driven architecture', aliases: ['event-driven architecture', 'event sourcing', 'cqrs'] },
    { canonical: 'api design', aliases: ['api design', 'api development', 'api gateway'] },
    { canonical: 'uml', aliases: ['uml', 'unified modeling language', 'unified modelling language'] },
    { canonical: 'design patterns', aliases: ['design patterns', 'software design patterns', 'solid principles', 'solid', 'نماذج تصميم'] },

    // ── Sales, Customer Service & E-commerce (High Demand in Arab Market) ──
    { canonical: 'b2b sales', aliases: ['b2b sales', 'b2b', 'corporate sales', 'مبيعات شركات'] },
    { canonical: 'b2c sales', aliases: ['b2c sales', 'b2c', 'telesales', 'retail sales', 'مبيعات الأفراد', 'مبيعات الهاتف', 'مبيعات التجزئة'] },
    { canonical: 'customer service', aliases: ['customer service', 'customer support', 'help desk', 'خدمة عملاء', 'دعم فني'] },
    { canonical: 'crm', aliases: ['crm', 'customer relationship management', 'salesforce', 'hubspot', 'odoo crm', 'ادارة علاقات العملاء'] },
    { canonical: 'e-commerce', aliases: ['e-commerce', 'ecommerce', 'shopify', 'woocommerce', 'magento', 'zid', 'salla', 'تجارة الكترونية', 'سلة', 'زد'] },
    { canonical: 'dropshipping', aliases: ['dropshipping', 'دروبشيبينج'] },
    { canonical: 'account management', aliases: ['account management', 'key account manager', 'ادارة حسابات'] },

    // ── Media, Translation & Content Creation ───────────────────────────────
    { canonical: 'translation', aliases: ['translation', 'translator', 'localization', 'ترجمة', 'مترجم'] },
    { canonical: 'copywriting', aliases: ['copywriting', 'content writing', 'creative writing', 'كتابة محتوى', 'كوبي رايتر'] },
    { canonical: 'video editing', aliases: ['video editing', 'premiere pro', 'after effects', 'final cut', 'مونتاج', 'تحرير فيديو'] },
    { canonical: 'voice over', aliases: ['voice over', 'dubbing', 'تعليق صوتي'] },
    { canonical: 'journalism', aliases: ['journalism', 'news writing', 'صحافة', 'اعلام'] },

    // ── Engineering & Construction (Gulf & Egypt Focus) ─────────────────────
    { canonical: 'civil engineering', aliases: ['civil engineering', 'structural engineering', 'هندسة مدنية', 'مهندس مدني'] },
    { canonical: 'architecture', aliases: ['architecture', 'architectural design', 'هندسة معمارية', 'مهندس معماري'] },
    { canonical: 'mechanical engineering', aliases: ['mechanical engineering', 'hvac', 'mep', 'هندسة ميكانيكية'] },
    { canonical: 'electrical engineering', aliases: ['electrical engineering', 'power systems', 'هندسة كهربائية'] },
    { canonical: 'autocad', aliases: ['autocad', 'cad', 'اوتوكاد'] },
    { canonical: 'revit', aliases: ['revit', 'bim', 'building information modeling', 'ريفيت'] },
    { canonical: 'primavera', aliases: ['primavera', 'primavera p6', 'برايمافيرا'] },
    { canonical: 'quantity surveying', aliases: ['quantity surveying', 'qs', 'حصر كميات'] },

    // ── Education & Training ────────────────────────────────────────────────
    { canonical: 'teaching', aliases: ['teaching', 'tutoring', 'instruction', 'تدريس', 'معلم', 'مدرس'] },
    { canonical: 'instructional design', aliases: ['instructional design', 'e-learning', 'curriculum development', 'تصميم تعليمي'] },
    { canonical: 'corporate training', aliases: ['corporate training', 'training delivery', 'تدريب شركات'] },

    // ── Healthcare & Administration ─────────────────────────────────────────
    { canonical: 'healthcare administration', aliases: ['healthcare administration', 'hospital management', 'medical billing', 'ادارة مستشفيات', 'ادارة رعاية صحية'] },
    { canonical: 'medical coding', aliases: ['medical coding', 'icd-10', 'cpt', 'ترميز طبي'] },
    { canonical: 'nursing', aliases: ['nursing', 'patient care', 'تمريض'] },
    { canonical: 'pharmacy', aliases: ['pharmacy', 'pharmacist', 'صيدلة', 'صيدلي'] },

    // ── Legal & Compliance ──────────────────────────────────────────────────
    { canonical: 'legal counseling', aliases: ['legal counseling', 'contract law', 'corporate law', 'استشارات قانونية', 'محاماة', 'شؤون قانونية'] },
    { canonical: 'intellectual property', aliases: ['intellectual property', 'ip law', 'ملكية فكرية'] },

    // ── Blockchain & Web3 ───────────────────────────────────────────────────
    { canonical: 'blockchain', aliases: ['blockchain', 'distributed ledger', 'بلوكتشين'] },
    { canonical: 'solidity', aliases: ['solidity', 'smart contracts', 'عقود ذكية'] },
    { canonical: 'web3', aliases: ['web3', 'web 3', 'defi', 'dapp', 'ويب ثري'] },

    // ── IoT & Embedded ──────────────────────────────────────────────────────
    { canonical: 'iot', aliases: ['iot', 'internet of things', 'انترنت الاشياء'] },
    { canonical: 'embedded systems', aliases: ['embedded systems', 'embedded', 'firmware', 'انظمة مدمجة'] },
    { canonical: 'arduino', aliases: ['arduino', 'اردوينو'] },
    { canonical: 'raspberry pi', aliases: ['raspberry pi', 'rpi', 'راسبيري باي'] },

    // ── Other Technical ─────────────────────────────────────────────────────
    { canonical: 'websocket', aliases: ['websocket', 'websockets', 'socket.io'] },
    { canonical: 'regex', aliases: ['regex', 'regular expressions', 'regexp'] },
    { canonical: 'oauth', aliases: ['oauth', 'oauth2', 'jwt', 'authentication', 'authorization'] },
    { canonical: 'webpack', aliases: ['webpack', 'bundler', 'vite', 'rollup', 'esbuild'] },
    { canonical: 'storybook', aliases: ['storybook', 'component library'] },

    // ══════════════════════════════════════════════════════════════════════════
    //  ARAB MARKET — HIGH-DEMAND SECTORS (Egypt, Saudi, UAE, GCC)
    // ══════════════════════════════════════════════════════════════════════════

    // ── Supply Chain & Logistics (Top GCC Demand) ───────────────────────────
    { canonical: 'supply chain management', aliases: ['supply chain management', 'supply chain', 'scm', 'سلسلة امداد', 'ادارة سلسلة التوريد'] },
    { canonical: 'procurement', aliases: ['procurement', 'purchasing', 'sourcing', 'مشتريات', 'توريد'] },
    { canonical: 'warehouse management', aliases: ['warehouse management', 'wms', 'warehouse operations', 'ادارة مستودعات'] },
    { canonical: 'freight forwarding', aliases: ['freight forwarding', 'shipping', 'freight', 'شحن', 'تخليص جمركي'] },
    { canonical: 'import export', aliases: ['import export', 'international trade', 'customs', 'استيراد وتصدير', 'تجارة دولية'] },
    { canonical: 'last mile delivery', aliases: ['last mile delivery', 'delivery management', 'fleet management', 'توصيل'] },

    // ── Oil & Gas & Energy (Gulf Core Industry) ─────────────────────────────
    { canonical: 'petroleum engineering', aliases: ['petroleum engineering', 'oil and gas', 'oil & gas', 'upstream', 'downstream', 'هندسة بترول', 'نفط وغاز'] },
    { canonical: 'drilling engineering', aliases: ['drilling engineering', 'drilling', 'well engineering', 'حفر'] },
    { canonical: 'process engineering', aliases: ['process engineering', 'chemical engineering', 'process design', 'هندسة عمليات', 'هندسة كيميائية'] },
    { canonical: 'hse', aliases: ['hse', 'health safety environment', 'safety officer', 'osha', 'nebosh', 'iosh', 'السلامة والصحة المهنية', 'مسؤول سلامة'] },
    { canonical: 'piping engineering', aliases: ['piping engineering', 'piping design', 'pdms', 'هندسة انابيب'] },
    { canonical: 'instrumentation', aliases: ['instrumentation', 'control systems', 'scada', 'plc', 'dcs', 'اجهزة قياس وتحكم'] },

    // ── Renewable Energy & Sustainability (Vision 2030 / UAE Green) ──────────
    { canonical: 'renewable energy', aliases: ['renewable energy', 'clean energy', 'green energy', 'طاقة متجددة'] },
    { canonical: 'solar energy', aliases: ['solar energy', 'solar panels', 'photovoltaic', 'pv', 'طاقة شمسية'] },
    { canonical: 'wind energy', aliases: ['wind energy', 'wind turbine', 'طاقة رياح'] },
    { canonical: 'sustainability', aliases: ['sustainability', 'esg', 'environmental management', 'استدامة'] },
    { canonical: 'carbon management', aliases: ['carbon management', 'carbon footprint', 'net zero', 'ادارة الكربون'] },

    // ── Hospitality & Tourism (Egypt, UAE, Saudi Boom) ───────────────────────
    { canonical: 'hospitality management', aliases: ['hospitality management', 'hotel management', 'hospitality', 'ادارة فنادق', 'ادارة ضيافة'] },
    { canonical: 'tourism', aliases: ['tourism', 'travel', 'tour guide', 'سياحة', 'مرشد سياحي'] },
    { canonical: 'food and beverage', aliases: ['food and beverage', 'f&b', 'catering', 'food service', 'اغذية ومشروبات'] },
    { canonical: 'event management', aliases: ['event management', 'event planning', 'conferences', 'تنظيم فعاليات', 'ادارة مؤتمرات'] },
    { canonical: 'front office', aliases: ['front office', 'receptionist', 'front desk', 'استقبال'] },
    { canonical: 'chef', aliases: ['chef', 'culinary', 'cooking', 'شيف', 'طبخ', 'طاهي'] },
    { canonical: 'barista', aliases: ['barista', 'coffee', 'باريستا'] },

    // ── Telecom & Networking (Egypt & Gulf Infrastructure) ───────────────────
    { canonical: 'telecommunications', aliases: ['telecommunications', 'telecom', '5g', '4g', 'lte', 'اتصالات'] },
    { canonical: 'network engineering', aliases: ['network engineering', 'network admin', 'ccna', 'ccnp', 'هندسة شبكات', 'مهندس شبكات'] },
    { canonical: 'voip', aliases: ['voip', 'ip telephony', 'unified communications', 'اتصالات عبر الانترنت'] },

    // ── Real Estate & Property (Gulf & Egypt High Demand) ───────────────────
    { canonical: 'real estate', aliases: ['real estate', 'property management', 'real estate agent', 'broker', 'عقارات', 'وسيط عقاري'] },
    { canonical: 'property valuation', aliases: ['property valuation', 'appraisal', 'تقييم عقاري'] },
    { canonical: 'facilities management', aliases: ['facilities management', 'fm', 'building management', 'ادارة مرافق'] },

    // ── Insurance & Actuarial ───────────────────────────────────────────────
    { canonical: 'insurance', aliases: ['insurance', 'underwriting', 'claims management', 'تأمين'] },
    { canonical: 'actuarial science', aliases: ['actuarial science', 'actuary', 'علوم اكتوارية'] },

    // ── Professional Certifications & Accounting (High Arab Market Value) ───
    { canonical: 'cpa', aliases: ['cpa', 'certified public accountant', 'محاسب قانوني'] },
    { canonical: 'cma', aliases: ['cma', 'certified management accountant', 'محاسب اداري'] },
    { canonical: 'acca', aliases: ['acca', 'association of chartered certified accountants'] },
    { canonical: 'cfa', aliases: ['cfa', 'chartered financial analyst', 'محلل مالي معتمد'] },
    { canonical: 'ifrs', aliases: ['ifrs', 'international financial reporting standards', 'معايير محاسبة دولية'] },
    { canonical: 'auditing', aliases: ['auditing', 'internal audit', 'external audit', 'مراجعة حسابات', 'تدقيق'] },
    { canonical: 'taxation', aliases: ['taxation', 'tax', 'vat', 'ضرائب', 'ضريبة القيمة المضافة'] },
    { canonical: 'quickbooks', aliases: ['quickbooks', 'كويك بوكس'] },

    // ── Administration & Operations ─────────────────────────────────────────
    { canonical: 'office administration', aliases: ['office administration', 'admin', 'office management', 'executive assistant', 'secretary', 'ادارة مكتبية', 'سكرتارية'] },
    { canonical: 'operations management', aliases: ['operations management', 'operations', 'ops', 'ادارة عمليات'] },
    { canonical: 'document control', aliases: ['document control', 'document management', 'dms', 'ضبط وثائق'] },
    { canonical: 'scheduling', aliases: ['scheduling', 'planning', 'resource scheduling', 'جدولة', 'تخطيط'] },

    // ── Retail & FMCG (Saudi & Egypt Consumer Market) ────────────────────────
    { canonical: 'retail management', aliases: ['retail management', 'store management', 'merchandising', 'ادارة تجزئة', 'ادارة متجر'] },
    { canonical: 'visual merchandising', aliases: ['visual merchandising', 'vm', 'تنسيق عرض'] },
    { canonical: 'point of sale', aliases: ['point of sale', 'pos', 'cashier', 'نقاط بيع', 'كاشير'] },
    { canonical: 'fmcg', aliases: ['fmcg', 'fast moving consumer goods', 'consumer goods', 'سلع استهلاكية'] },

    // ── Aviation & Maritime (Gulf Hub) ──────────────────────────────────────
    { canonical: 'aviation', aliases: ['aviation', 'airline', 'pilot', 'flight operations', 'طيران'] },
    { canonical: 'maritime', aliases: ['maritime', 'shipping', 'marine engineering', 'بحرية', 'هندسة بحرية'] },

    // ── Manufacturing & Quality ─────────────────────────────────────────────
    { canonical: 'manufacturing', aliases: ['manufacturing', 'production', 'factory', 'تصنيع', 'انتاج'] },
    { canonical: 'quality control', aliases: ['quality control', 'qc', 'quality management', 'iso 9001', 'ضبط جودة', 'ادارة جودة'] },
    { canonical: 'lean manufacturing', aliases: ['lean manufacturing', 'kaizen', 'تصنيع رشيق'] },
    { canonical: 'maintenance', aliases: ['maintenance', 'preventive maintenance', 'corrective maintenance', 'صيانة'] },
    { canonical: 'cnc', aliases: ['cnc', 'cnc machining', 'cnc programming', 'تشغيل سي ان سي'] },
    { canonical: 'welding', aliases: ['welding', 'welder', 'لحام'] },

    // ── Banking & Financial Services (GCC Financial Hub) ────────────────────
    { canonical: 'banking', aliases: ['banking', 'retail banking', 'corporate banking', 'islamic banking', 'مصرفية', 'بنوك'] },
    { canonical: 'investment', aliases: ['investment', 'portfolio management', 'asset management', 'استثمار'] },
    { canonical: 'risk analysis', aliases: ['risk analysis', 'credit risk', 'market risk', 'تحليل مخاطر'] },
    { canonical: 'anti money laundering', aliases: ['anti money laundering', 'aml', 'kyc', 'know your customer', 'مكافحة غسل اموال'] },

    // ── Call Center & BPO (Egypt #1 Outsourcing Hub) ────────────────────────
    { canonical: 'call center', aliases: ['call center', 'contact center', 'bpo', 'outsourcing', 'كول سنتر', 'مركز اتصال'] },
    { canonical: 'technical support', aliases: ['technical support', 'it support', 'l1 support', 'l2 support', 'دعم تقني'] },

    // ── Freelancing & Remote Work (Growing Arab Digital Economy) ─────────────
    { canonical: 'freelancing', aliases: ['freelancing', 'freelance', 'upwork', 'fiverr', 'mostaql', 'khamsat', 'عمل حر', 'مستقل', 'خمسات'] },
    { canonical: 'wordpress', aliases: ['wordpress', 'cms', 'content management system', 'ووردبريس'] },
    { canonical: 'canva', aliases: ['canva', 'كانفا'] },

    // ── Education Specializations (Saudi & Egypt Education Sector) ──────────
    { canonical: 'stem education', aliases: ['stem', 'stem education', 'science technology engineering math'] },
    { canonical: 'special education', aliases: ['special education', 'special needs', 'تربية خاصة'] },
    { canonical: 'early childhood education', aliases: ['early childhood education', 'kindergarten', 'preschool', 'رياض اطفال', 'تعليم مبكر'] },

    // ── Medicine & Clinical (Healthcare Demand) ─────────────────────────────
    { canonical: 'radiology', aliases: ['radiology', 'x-ray', 'mri', 'ct scan', 'اشعة'] },
    { canonical: 'laboratory', aliases: ['laboratory', 'lab technician', 'medical laboratory', 'مختبرات', 'تحاليل طبية'] },
    { canonical: 'physiotherapy', aliases: ['physiotherapy', 'physical therapy', 'rehabilitation', 'علاج طبيعي'] },
    { canonical: 'dentistry', aliases: ['dentistry', 'dental', 'dentist', 'طب اسنان'] },
    { canonical: 'clinical research', aliases: ['clinical research', 'clinical trials', 'gcp', 'ابحاث سريرية'] },
    { canonical: 'telemedicine', aliases: ['telemedicine', 'telehealth', 'طب عن بعد'] },

    // ══════════════════════════════════════════════════════════════════════════
    //  MASSIVE EXPANSION — 1000+ NEW SKILLS (Tech, Business, Soft, Arabic)
    // ══════════════════════════════════════════════════════════════════════════

    // ── Modern Web & JavaScript Ecosystem ──────────────────────────────────
    { canonical: 'vite', aliases: ['vite', 'vitejs'] },
    { canonical: 'rollup', aliases: ['rollup', 'rollupjs'] },
    { canonical: 'esbuild', aliases: ['esbuild'] },
    { canonical: 'parcel', aliases: ['parcel', 'parceljs'] },
    { canonical: 'babel', aliases: ['babel', 'babeljs'] },
    { canonical: 'jest', aliases: ['jest', 'jestjs'] },
    { canonical: 'vitest', aliases: ['vitest'] },
    { canonical: 'react testing library', aliases: ['react testing library', 'rtl'] },
    { canonical: 'mocha', aliases: ['mocha', 'mochajs'] },
    { canonical: 'chai', aliases: ['chai', 'chaijs'] },
    { canonical: 'jasmine', aliases: ['jasmine'] },
    { canonical: 'puppeteer', aliases: ['puppeteer'] },
    { canonical: 'zod', aliases: ['zod'] },
    { canonical: 'yup', aliases: ['yup'] },
    { canonical: 'formik', aliases: ['formik'] },
    { canonical: 'react hook form', aliases: ['react hook form', 'rhf'] },
    { canonical: 'redux', aliases: ['redux', 'redux toolkit', 'rtk'] },
    { canonical: 'zustand', aliases: ['zustand'] },
    { canonical: 'recoil', aliases: ['recoil'] },
    { canonical: 'mobx', aliases: ['mobx'] },
    { canonical: 'react query', aliases: ['react query', 'tanstack query', 'tanstack'] },
    { canonical: 'swr', aliases: ['swr'] },
    { canonical: 'apollo graphql', aliases: ['apollo', 'apollo client', 'apollo server'] },
    { canonical: 'relay', aliases: ['relay', 'relay graphql'] },
    { canonical: 'styled components', aliases: ['styled components', 'styled-components'] },
    { canonical: 'emotion', aliases: ['emotion', 'emotion css'] },
    { canonical: 'chakra ui', aliases: ['chakra ui', 'chakra'] },
    { canonical: 'ant design', aliases: ['ant design', 'antd'] },
    { canonical: 'shadcn/ui', aliases: ['shadcn', 'shadcn ui', 'shadcn/ui'] },
    { canonical: 'radix ui', aliases: ['radix ui', 'radix'] },
    { canonical: 'framer motion', aliases: ['framer motion', 'framer'] },
    { canonical: 'three.js', aliases: ['three.js', 'threejs', 'webgl'] },
    { canonical: 'd3.js', aliases: ['d3', 'd3.js', 'd3js'] },
    { canonical: 'chart.js', aliases: ['chart.js', 'chartjs'] },
    { canonical: 'socket.io', aliases: ['socket.io', 'socketio'] },
    { canonical: 'webrtc', aliases: ['webrtc'] },
    { canonical: 'capacitor', aliases: ['capacitor', 'capacitorjs'] },
    { canonical: 'cordova', aliases: ['cordova', 'apache cordova', 'phonegap'] },
    { canonical: 'electron', aliases: ['electron', 'electronjs'] },
    { canonical: 'tauri', aliases: ['tauri'] },
    { canonical: 'typeorm', aliases: ['typeorm'] },
    { canonical: 'prisma', aliases: ['prisma', 'prisma orm'] },
    { canonical: 'sequelize', aliases: ['sequelize'] },
    { canonical: 'mongoose', aliases: ['mongoose'] },

    // ── Backend & Systems Programming ──────────────────────────────────────
    { canonical: 'spring boot', aliases: ['spring boot', 'springboot'] },
    { canonical: 'hibernate', aliases: ['hibernate', 'hibernate orm'] },
    { canonical: 'maven', aliases: ['maven', 'apache maven'] },
    { canonical: 'gradle', aliases: ['gradle'] },
    { canonical: 'junit', aliases: ['junit'] },
    { canonical: 'mockito', aliases: ['mockito'] },
    { canonical: 'asp.net core', aliases: ['asp.net core', '.net core', 'dotnet core'] },
    { canonical: 'entity framework', aliases: ['entity framework', 'ef', 'ef core'] },
    { canonical: 'linq', aliases: ['linq'] },
    { canonical: 'blazor', aliases: ['blazor'] },
    { canonical: 'xunit', aliases: ['xunit'] },
    { canonical: 'nunit', aliases: ['nunit'] },
    { canonical: 'django rest framework', aliases: ['django rest framework', 'drf'] },
    { canonical: 'celery', aliases: ['celery'] },
    { canonical: 'pytest', aliases: ['pytest', 'py test'] },
    { canonical: 'sqlalchemy', aliases: ['sqlalchemy'] },
    { canonical: 'pydantic', aliases: ['pydantic'] },
    { canonical: 'beautifulsoup', aliases: ['beautifulsoup', 'beautiful soup', 'bs4'] },
    { canonical: 'scrapy', aliases: ['scrapy'] },
    { canonical: 'ruby', aliases: ['ruby', 'rb'] },
    { canonical: 'rspec', aliases: ['rspec'] },
    { canonical: 'sidekiq', aliases: ['sidekiq'] },
    { canonical: 'capistrano', aliases: ['capistrano'] },
    { canonical: 'symphony', aliases: ['symphony', 'symphony php', 'symfony'] },
    { canonical: 'codeigniter', aliases: ['codeigniter'] },
    { canonical: 'yii', aliases: ['yii', 'yii2'] },
    { canonical: 'cakephp', aliases: ['cakephp'] },
    { canonical: 'gin', aliases: ['gin', 'gin-gonic'] },
    { canonical: 'echo', aliases: ['echo', 'echo framework'] },
    { canonical: 'fiber', aliases: ['fiber', 'gofiber'] },
    { canonical: 'actix', aliases: ['actix', 'actix-web'] },
    { canonical: 'rocket', aliases: ['rocket', 'rocket.rs'] },
    { canonical: 'tokio', aliases: ['tokio'] },
    { canonical: 'qt', aliases: ['qt', 'pyqt', 'pyside'] },
    { canonical: 'make', aliases: ['make', 'makefile'] },
    { canonical: 'cmake', aliases: ['cmake'] },
    { canonical: 'shell', aliases: ['shell', 'bash', 'zsh', 'sh'] },
    { canonical: 'powershell', aliases: ['powershell', 'pwsh'] },
    { canonical: 'awk', aliases: ['awk'] },
    { canonical: 'sed', aliases: ['sed'] },
    { canonical: 'grep', aliases: ['grep'] },

    // ── Databases & Caching ─────────────────────────────────────────────────
    { canonical: 'mysql', aliases: ['mysql', 'my sql'] },
    { canonical: 'postgresql', aliases: ['postgresql', 'postgres', 'psql'] },
    { canonical: 'sqlite', aliases: ['sqlite', 'sqlite3'] },
    { canonical: 'sql server', aliases: ['sql server', 'mssql', 'microsoft sql server'] },
    { canonical: 'oracle', aliases: ['oracle', 'oracle database', 'oracle db'] },
    { canonical: 'mongodb', aliases: ['mongodb', 'mongo'] },
    { canonical: 'mariadb', aliases: ['mariadb', 'maria db'] },
    { canonical: 'db2', aliases: ['db2', 'ibm db2'] },
    { canonical: 'couchbase', aliases: ['couchbase'] },
    { canonical: 'couchdb', aliases: ['couchdb'] },
    { canonical: 'cassandra', aliases: ['cassandra', 'apache cassandra'] },
    { canonical: 'dynamodb', aliases: ['dynamodb', 'amazon dynamodb'] },
    { canonical: 'cosmos db', aliases: ['cosmos db', 'azure cosmos db'] },
    { canonical: 'redis', aliases: ['redis'] },
    { canonical: 'memcached', aliases: ['memcached'] },
    { canonical: 'neo4j', aliases: ['neo4j'] },
    { canonical: 'arangodb', aliases: ['arangodb'] },
    { canonical: 'influxdb', aliases: ['influxdb'] },
    { canonical: 'timescaledb', aliases: ['timescaledb'] },
    { canonical: 'clickhouse', aliases: ['clickhouse'] },
    { canonical: 'elasticsearch', aliases: ['elasticsearch', 'elk', 'elastic search'] },
    { canonical: 'solr', aliases: ['solr', 'apache solr'] },
    { canonical: 'algolia', aliases: ['algolia'] },
    { canonical: 'meilisearch', aliases: ['meilisearch'] },
    { canonical: 'pinecone', aliases: ['pinecone', 'vector db', 'vector database'] },
    { canonical: 'milvus', aliases: ['milvus'] },
    { canonical: 'weaviate', aliases: ['weaviate'] },
    { canonical: 'qdrant', aliases: ['qdrant'] },

    // ── Cloud & DevOps ──────────────────────────────────────────────────────
    { canonical: 'aws ec2', aliases: ['ec2', 'amazon ec2'] },
    { canonical: 'aws s3', aliases: ['s3', 'amazon s3'] },
    { canonical: 'aws lambda', aliases: ['lambda', 'aws lambda'] },
    { canonical: 'aws rds', aliases: ['rds', 'aws rds', 'amazon rds'] },
    { canonical: 'aws ecs', aliases: ['ecs', 'amazon ecs'] },
    { canonical: 'aws eks', aliases: ['eks', 'amazon eks'] },
    { canonical: 'azure devops', aliases: ['azure devops', 'vsts', 'tfs'] },
    { canonical: 'google kubernetes engine', aliases: ['gke', 'google kubernetes engine'] },
    { canonical: 'azure kubernetes service', aliases: ['aks', 'azure kubernetes service'] },
    { canonical: 'digitalocean', aliases: ['digitalocean', 'digital ocean', 'do'] },
    { canonical: 'heroku', aliases: ['heroku'] },
    { canonical: 'vercel', aliases: ['vercel'] },
    { canonical: 'netlify', aliases: ['netlify'] },
    { canonical: 'cloudflare', aliases: ['cloudflare', 'cloudflare workers'] },
    { canonical: 'docker compose', aliases: ['docker compose', 'docker-compose'] },
    { canonical: 'kubernetes', aliases: ['kubernetes', 'k8s'] },
    { canonical: 'helm', aliases: ['helm', 'helm charts'] },
    { canonical: 'istio', aliases: ['istio', 'service mesh'] },
    { canonical: 'argocd', aliases: ['argocd', 'argo cd'] },
    { canonical: 'flux', aliases: ['flux', 'fluxcd'] },
    { canonical: 'terraform', aliases: ['terraform', 'tf'] },
    { canonical: 'pulumi', aliases: ['pulumi'] },
    { canonical: 'ansible', aliases: ['ansible'] },
    { canonical: 'chef', aliases: ['chef'] },
    { canonical: 'puppet', aliases: ['puppet'] },
    { canonical: 'jenkins', aliases: ['jenkins'] },
    { canonical: 'gitlab ci', aliases: ['gitlab ci', 'gitlab-ci', 'gitlab pipelines'] },
    { canonical: 'github actions', aliases: ['github actions', 'gh actions', 'actions'] },
    { canonical: 'circleci', aliases: ['circleci', 'circle ci'] },
    { canonical: 'travis ci', aliases: ['travis ci', 'travis-ci'] },
    { canonical: 'bitbucket pipelines', aliases: ['bitbucket pipelines'] },
    { canonical: 'teamcity', aliases: ['teamcity'] },
    { canonical: 'bamboo', aliases: ['bamboo'] },
    { canonical: 'prometheus', aliases: ['prometheus'] },
    { canonical: 'grafana', aliases: ['grafana'] },
    { canonical: 'datadog', aliases: ['datadog', 'dd'] },
    { canonical: 'new relic', aliases: ['new relic', 'newrelic'] },
    { canonical: 'dynatrace', aliases: ['dynatrace'] },
    { canonical: 'appdynamics', aliases: ['appdynamics'] },
    { canonical: 'elk stack', aliases: ['elk stack', 'elk', 'elastic stack'] },
    { canonical: 'logstash', aliases: ['logstash'] },
    { canonical: 'kibana', aliases: ['kibana'] },
    { canonical: 'fluentd', aliases: ['fluentd'] },
    { canonical: 'splunk', aliases: ['splunk'] },
    { canonical: 'jaeger', aliases: ['jaeger'] },
    { canonical: 'zipkin', aliases: ['zipkin'] },
    { canonical: 'opentelemetry', aliases: ['opentelemetry', 'otel'] },
    { canonical: 'nginx', aliases: ['nginx'] },
    { canonical: 'apache http server', aliases: ['apache', 'apache http server', 'httpd'] },
    { canonical: 'haproxy', aliases: ['haproxy', 'ha proxy'] },
    { canonical: 'traefik', aliases: ['traefik'] },
    { canonical: 'envoy', aliases: ['envoy', 'envoy proxy'] },
    { canonical: 'linux administration', aliases: ['linux administration', 'sysadmin', 'system administration', 'system administrator', 'ادارة انظمة'] },
    { canonical: 'windows server', aliases: ['windows server', 'windows administration'] },
    { canonical: 'active directory', aliases: ['active directory', 'ad'] },

    // ── Data Engineering & Big Data ────────────────────────────────────────
    { canonical: 'apache spark', aliases: ['apache spark', 'spark', 'pyspark', 'spark sql'] },
    { canonical: 'apache hadoop', aliases: ['apache hadoop', 'hadoop', 'mapreduce', 'hdfs'] },
    { canonical: 'apache hive', aliases: ['apache hive', 'hive'] },
    { canonical: 'apache pig', aliases: ['apache pig', 'pig'] },
    { canonical: 'apache hbase', aliases: ['apache hbase', 'hbase'] },
    { canonical: 'apache flink', aliases: ['apache flink', 'flink'] },
    { canonical: 'apache storm', aliases: ['apache storm', 'storm'] },
    { canonical: 'apache kafka', aliases: ['apache kafka', 'kafka', 'kafka streams', 'confluent'] },
    { canonical: 'rabbitmq', aliases: ['rabbitmq', 'rabbit mq'] },
    { canonical: 'activemq', aliases: ['activemq', 'apache activemq'] },
    { canonical: 'zeromq', aliases: ['zeromq', 'zmq'] },
    { canonical: 'sns', aliases: ['sns', 'amazon sns', 'simple notification service'] },
    { canonical: 'sqs', aliases: ['sqs', 'amazon sqs', 'simple queue service'] },
    { canonical: 'kinesis', aliases: ['kinesis', 'amazon kinesis'] },
    { canonical: 'pubsub', aliases: ['pubsub', 'google pubsub', 'google cloud pub/sub'] },
    { canonical: 'apache airflow', aliases: ['apache airflow', 'airflow'] },
    { canonical: 'luigi', aliases: ['luigi'] },
    { canonical: 'prefect', aliases: ['prefect'] },
    { canonical: 'dagster', aliases: ['dagster'] },
    { canonical: 'dbt', aliases: ['dbt', 'data build tool'] },
    { canonical: 'snowflake', aliases: ['snowflake', 'snowflake data warehouse'] },
    { canonical: 'google bigquery', aliases: ['bigquery', 'google bigquery', 'bq'] },
    { canonical: 'amazon redshift', aliases: ['redshift', 'amazon redshift'] },
    { canonical: 'azure synapse', aliases: ['azure synapse', 'synapse analytics'] },
    { canonical: 'databricks', aliases: ['databricks'] },
    { canonical: 'talend', aliases: ['talend'] },
    { canonical: 'informatica', aliases: ['informatica', 'powercenter'] },
    { canonical: 'pentaho', aliases: ['pentaho'] },
    { canonical: 'alteryx', aliases: ['alteryx'] },
    { canonical: 'ssis', aliases: ['ssis', 'sql server integration services'] },
    { canonical: 'ssas', aliases: ['ssas', 'sql server analysis services'] },
    { canonical: 'ssrs', aliases: ['ssrs', 'sql server reporting services'] },
    { canonical: 'data modeling', aliases: ['data modeling', 'dimensional modeling', 'star schema', 'snowflake schema', 'data vault'] },
    { canonical: 'etl', aliases: ['etl', 'extract transform load'] },
    { canonical: 'elt', aliases: ['elt', 'extract load transform'] },
    { canonical: 'data governance', aliases: ['data governance', 'حوكمة بيانات'] },
    { canonical: 'data quality', aliases: ['data quality', 'جودة بيانات'] },
    { canonical: 'master data management', aliases: ['master data management', 'mdm'] },
    { canonical: 'data catalog', aliases: ['data catalog'] },

    // ── AI, ML & Data Science ──────────────────────────────────────────────
    { canonical: 'pandas', aliases: ['pandas', 'بانداز'] },
    { canonical: 'numpy', aliases: ['numpy', 'نمباي'] },
    { canonical: 'scipy', aliases: ['scipy'] },
    { canonical: 'scikit-learn', aliases: ['scikit-learn', 'sklearn'] },
    { canonical: 'tensorflow', aliases: ['tensorflow', 'tf'] },
    { canonical: 'pytorch', aliases: ['pytorch'] },
    { canonical: 'keras', aliases: ['keras'] },
    { canonical: 'xgboost', aliases: ['xgboost'] },
    { canonical: 'lightgbm', aliases: ['lightgbm'] },
    { canonical: 'catboost', aliases: ['catboost'] },
    { canonical: 'statsmodels', aliases: ['statsmodels'] },
    { canonical: 'matplotlib', aliases: ['matplotlib', 'مات بلوت ليب'] },
    { canonical: 'seaborn', aliases: ['seaborn'] },
    { canonical: 'plotly', aliases: ['plotly', 'dash'] },
    { canonical: 'bokeh', aliases: ['bokeh'] },
    { canonical: 'altair', aliases: ['altair'] },
    { canonical: 'streamlit', aliases: ['streamlit'] },
    { canonical: 'gradio', aliases: ['gradio'] },
    { canonical: 'hugging face', aliases: ['hugging face', 'huggingface', 'transformers'] },
    { canonical: 'spacy', aliases: ['spacy'] },
    { canonical: 'nltk', aliases: ['nltk', 'natural language toolkit'] },
    { canonical: 'gensim', aliases: ['gensim'] },
    { canonical: 'computer vision', aliases: ['computer vision', 'cv', 'رؤية حاسوبية'] },
    { canonical: 'opencv', aliases: ['opencv', 'open cv'] },
    { canonical: 'yolo', aliases: ['yolo', 'you only look once'] },
    { canonical: 'nlp', aliases: ['nlp', 'natural language processing', 'معالجة لغات طبيعية'] },
    { canonical: 'large language models', aliases: ['llm', 'llms', 'large language models', 'gpt', 'bert', 'llama', ' claude'] },
    { canonical: 'prompt engineering', aliases: ['prompt engineering', 'هندسة اوامر'] },
    { canonical: 'rag', aliases: ['rag', 'retrieval-augmented generation'] },
    { canonical: 'langchain', aliases: ['langchain'] },
    { canonical: 'llamaindex', aliases: ['llamaindex', 'llama-index'] },
    { canonical: 'reinforcement learning', aliases: ['reinforcement learning', 'rl', 'تعلم معزز'] },
    { canonical: 'time series analysis', aliases: ['time series', 'time series analysis', 'forecasting', 'arima', 'prophet'] },
    { canonical: 'a/b testing', aliases: ['a/b testing', 'ab testing', 'split testing', 'hypothesis testing', 'اختبار a/b'] },
    { canonical: 'statistics', aliases: ['statistics', 'statistical analysis', 'احصاء'] },
    { canonical: 'mathematics', aliases: ['mathematics', 'calculus', 'linear algebra', 'رياضيات'] },
    { canonical: 'mlops', aliases: ['mlops', 'ml ops', 'machine learning operations'] },
    { canonical: 'kubeflow', aliases: ['kubeflow'] },
    { canonical: 'mlflow', aliases: ['mlflow'] },
    { canonical: 'sagemaker', aliases: ['sagemaker', 'amazon sagemaker'] },
    { canonical: 'azure ml', aliases: ['azure ml', 'azure machine learning'] },
    { canonical: 'vertex ai', aliases: ['vertex ai', 'google vertex ai'] },

    // ── Cybersecurity & Penetration Testing ────────────────────────────────
    { canonical: 'cybersecurity', aliases: ['cybersecurity', 'cyber security', 'infosec', 'information security', 'امن سيبراني'] },
    { canonical: 'penetration testing', aliases: ['penetration testing', 'pentesting', 'ethical hacking', 'اختبار اختراق'] },
    { canonical: 'vulnerability assessment', aliases: ['vulnerability assessment', 'vulnerability scanning', 'تقييم ثغرات'] },
    { canonical: 'network security', aliases: ['network security', 'امن شبكات'] },
    { canonical: 'application security', aliases: ['application security', 'appsec'] },
    { canonical: 'cloud security', aliases: ['cloud security', 'امن سحابي'] },
    { canonical: 'endpoint security', aliases: ['endpoint security'] },
    { canonical: 'identity and access management', aliases: ['iam', 'identity and access management'] },
    { canonical: 'cryptography', aliases: ['cryptography', 'encryption', 'تشفير'] },
    { canonical: 'incident response', aliases: ['incident response', 'ir', 'استجابة حوادث'] },
    { canonical: 'digital forensics', aliases: ['digital forensics', 'forensics', 'ادلة رقمية'] },
    { canonical: 'malware analysis', aliases: ['malware analysis', 'reverse engineering'] },
    { canonical: 'soc', aliases: ['soc', 'security operations center', 'soc analyst'] },
    { canonical: 'siem', aliases: ['siem', 'security information and event management'] },
    { canonical: 'osint', aliases: ['osint', 'open-source intelligence'] },
    { canonical: 'owasp', aliases: ['owasp', 'owasp top 10'] },
    { canonical: 'metasploit', aliases: ['metasploit'] },
    { canonical: 'burp suite', aliases: ['burp suite'] },
    { canonical: 'wireshark', aliases: ['wireshark'] },
    { canonical: 'nmap', aliases: ['nmap'] },
    { canonical: 'nessus', aliases: ['nessus'] },
    { canonical: 'qualys', aliases: ['qualys'] },
    { canonical: 'kali linux', aliases: ['kali linux', 'kali'] },
    { canonical: 'cissp', aliases: ['cissp'] },
    { canonical: 'ceh', aliases: ['ceh', 'certified ethical hacker'] },
    { canonical: 'oscp', aliases: ['oscp'] },
    { canonical: 'cism', aliases: ['cism'] },
    { canonical: 'cisa', aliases: ['cisa'] },
    { canonical: 'security+', aliases: ['security+', 'comptia security+'] },
    { canonical: 'iso 27001', aliases: ['iso 27001', 'iso27001', 'isms'] },
    { canonical: 'gdpr', aliases: ['gdpr', 'data protection', 'data privacy', 'حماية بيانات'] },
    { canonical: 'hipaa', aliases: ['hipaa'] },
    { canonical: 'pci dss', aliases: ['pci dss', 'pcidss'] },
    { canonical: 'risk management', aliases: ['risk management', 'risk assessment', 'ادارة مخاطر'] },
    { canonical: 'compliance', aliases: ['compliance', 'regulatory compliance', 'امتثال'] },

    // ── Business, Management & Marketing ───────────────────────────────────
    { canonical: 'project management', aliases: ['project management', 'project manager', 'ادارة مشاريع', 'مدير مشروع'] },
    { canonical: 'program management', aliases: ['program management', 'ادارة برامج'] },
    { canonical: 'product management', aliases: ['product management', 'product manager', 'ادارة منتجات', 'مدير منتج'] },
    { canonical: 'agile', aliases: ['agile', 'agile methodology', 'اجايل'] },
    { canonical: 'scrum', aliases: ['scrum', 'scrum master', 'سكرم'] },
    { canonical: 'kanban', aliases: ['kanban', 'كانبان'] },
    { canonical: 'jira', aliases: ['jira', 'atlassian jira', 'جيرا'] },
    { canonical: 'confluence', aliases: ['confluence'] },
    { canonical: 'trello', aliases: ['trello', 'تريلو'] },
    { canonical: 'asana', aliases: ['asana'] },
    { canonical: 'monday.com', aliases: ['monday.com', 'monday'] },
    { canonical: 'notion', aliases: ['notion', 'نوشن'] },
    { canonical: 'business analysis', aliases: ['business analysis', 'business analyst', 'ba', 'تحليل اعمال'] },
    { canonical: 'requirements gathering', aliases: ['requirements gathering', 'requirements analysis', 'تجميع متطلبات'] },
    { canonical: 'process improvement', aliases: ['process improvement', 'business process improvement', 'bpr', 'تحسين عمليات'] },
    { canonical: 'six sigma', aliases: ['six sigma', '6 sigma', 'ستة سيجما'] },
    { canonical: 'lean', aliases: ['lean', 'lean management', 'لين'] },
    { canonical: 'change management', aliases: ['change management', 'ادارة تغيير'] },
    { canonical: 'stakeholder management', aliases: ['stakeholder management', 'ادارة اصحاب مصلحة'] },
    { canonical: 'strategic planning', aliases: ['strategic planning', 'تخطيط استراتيجي'] },
    { canonical: 'business development', aliases: ['business development', 'bizdev', 'تطوير اعمال'] },
    { canonical: 'sales', aliases: ['sales', 'b2b sales', 'b2c sales', 'مبيعات'] },
    { canonical: 'key account management', aliases: ['key account management', 'kam', 'ادارة حسابات'] },
    { canonical: 'crm', aliases: ['crm', 'customer relationship management', 'ادارة علاقات عملاء'] },
    { canonical: 'salesforce', aliases: ['salesforce'] },
    { canonical: 'hubspot', aliases: ['hubspot'] },
    { canonical: 'customer success', aliases: ['customer success', 'نجاح عملاء'] },
    { canonical: 'customer service', aliases: ['customer service', 'customer support', 'خدمة عملاء'] },
    { canonical: 'digital marketing', aliases: ['digital marketing', 'online marketing', 'تسويق رقمي'] },
    { canonical: 'seo', aliases: ['seo', 'search engine optimization', 'تحسين محركات بحث'] },
    { canonical: 'sem', aliases: ['sem', 'search engine marketing'] },
    { canonical: 'ppc', aliases: ['ppc', 'pay per click', 'google ads', 'adwords'] },
    { canonical: 'social media marketing', aliases: ['social media marketing', 'smm', 'social media management', 'تسويق سوشيال ميديا'] },
    { canonical: 'content marketing', aliases: ['content marketing', 'تسويق محتوى'] },
    { canonical: 'email marketing', aliases: ['email marketing', 'mailchimp', 'تسويق عبر البريد'] },
    { canonical: 'market research', aliases: ['market research', 'بحوث تسويق'] },
    { canonical: 'marketing strategy', aliases: ['marketing strategy', 'استراتيجية تسويق'] },
    { canonical: 'growth hacking', aliases: ['growth hacking'] },
    { canonical: 'e-commerce', aliases: ['e-commerce', 'ecommerce', 'تجارة الكترونية'] },
    { canonical: 'shopify', aliases: ['shopify', 'شوبيفاي'] },
    { canonical: 'magento', aliases: ['magento'] },
    { canonical: 'woocommerce', aliases: ['woocommerce'] },
    { canonical: 'b2b marketing', aliases: ['b2b marketing'] },
    { canonical: 'b2c marketing', aliases: ['b2c marketing'] },
    { canonical: 'brand management', aliases: ['brand management', 'branding', 'ادارة علامات تجارية'] },
    { canonical: 'public relations', aliases: ['public relations', 'pr', 'علاقات عامة'] },
    { canonical: 'corporate communications', aliases: ['corporate communications', 'اتصالات مؤسسية'] },
    { canonical: 'event management', aliases: ['event management', 'event planning', 'ادارة فعاليات'] },

    // ── Finance, Accounting & Economics ─────────────────────────────────────
    { canonical: 'accounting', aliases: ['accounting', 'bookkeeping', 'محاسبة'] },
    { canonical: 'financial reporting', aliases: ['financial reporting', 'تقارير مالية'] },
    { canonical: 'financial analysis', aliases: ['financial analysis', 'financial modeling', 'تحليل مالي'] },
    { canonical: 'budgeting', aliases: ['budgeting', 'forecasting', 'موازنة'] },
    { canonical: 'auditing', aliases: ['auditing', 'internal audit', 'external audit', 'تدقيق', 'مراجعة'] },
    { canonical: 'taxation', aliases: ['taxation', 'tax', 'ضرائب'] },
    { canonical: 'corporate finance', aliases: ['corporate finance', 'مالية مؤسسية'] },
    { canonical: 'investment banking', aliases: ['investment banking', 'بنوك استثمارية'] },
    { canonical: 'private equity', aliases: ['private equity', 'pe'] },
    { canonical: 'venture capital', aliases: ['venture capital', 'vc'] },
    { canonical: 'wealth management', aliases: ['wealth management', 'portfolio management', 'ادارة ثروات'] },
    { canonical: 'risk management (finance)', aliases: ['credit risk', 'market risk', 'operational risk', 'ادارة مخاطر مالية'] },
    { canonical: 'economics', aliases: ['economics', 'macroeconomics', 'microeconomics', 'اقتصاد'] },
    { canonical: 'ifrs', aliases: ['ifrs', 'international financial reporting standards'] },
    { canonical: 'gaap', aliases: ['gaap', 'us gaap'] },
    { canonical: 'erp', aliases: ['erp', 'enterprise resource planning', 'تخطيط موارد مؤسسية'] },
    { canonical: 'sap erp', aliases: ['sap', 'sap erp', 'sap fi/co', 'sap mm', 'sap sd'] },
    { canonical: 'oracle ebs', aliases: ['oracle ebs', 'oracle e-business suite'] },
    { canonical: 'oracle netsuite', aliases: ['netsuite', 'oracle netsuite'] },
    { canonical: 'microsoft dynamics', aliases: ['microsoft dynamics', 'dynamics 365', 'dynamics ax', 'dynamics nav'] },
    { canonical: 'quickbooks', aliases: ['quickbooks'] },
    { canonical: 'xero', aliases: ['xero'] },
    { canonical: 'payroll', aliases: ['payroll', 'payroll processing', 'رواتب'] },
    { canonical: 'accounts payable', aliases: ['accounts payable', 'ap'] },
    { canonical: 'accounts receivable', aliases: ['accounts receivable', 'ar'] },

    // ── Human Resources (HR) ───────────────────────────────────────────────
    { canonical: 'human resources', aliases: ['human resources', 'hr', 'موارد بشرية'] },
    { canonical: 'talent acquisition', aliases: ['talent acquisition', 'recruitment', 'recruiting', 'hiring', 'توظيف', 'استقطاب مواهب'] },
    { canonical: 'sourcing', aliases: ['sourcing', 'candidate sourcing', 'البحث عن مرشحين'] },
    { canonical: 'interviewing', aliases: ['interviewing', 'conducting interviews', 'مقابلات'] },
    { canonical: 'employee onboarding', aliases: ['employee onboarding', 'onboarding', 'تهيئة موظفين'] },
    { canonical: 'employee engagement', aliases: ['employee engagement', 'اندماج وظيفي'] },
    { canonical: 'employee relations', aliases: ['employee relations', 'علاقات موظفين'] },
    { canonical: 'performance management', aliases: ['performance management', 'performance appraisals', 'ادارة اداء'] },
    { canonical: 'training and development', aliases: ['training and development', 'learning and development', 'l&d', 'تدريب وتطوير'] },
    { canonical: 'instructional design', aliases: ['instructional design', 'تصميم تعليمي'] },
    { canonical: 'compensation and benefits', aliases: ['compensation and benefits', 'c&b', 'total rewards', 'تعويضات ومزايا'] },
    { canonical: 'hr policies', aliases: ['hr policies', 'hr compliance', 'سياسات الموارد البشرية'] },
    { canonical: 'labor law', aliases: ['labor law', 'employment law', 'قانون عمل'] },
    { canonical: 'hris', aliases: ['hris', 'hrms', 'human resources information system'] },
    { canonical: 'workday', aliases: ['workday'] },
    { canonical: 'sap successfactors', aliases: ['successfactors', 'sap successfactors'] },
    { canonical: 'bamboo hr', aliases: ['bamboohr', 'bamboo hr'] },
    { canonical: 'organizational development', aliases: ['organizational development', 'od', 'تطوير تنظيمي'] },

    // ── Supply Chain, Logistics & Manufacturing ─────────────────────────────
    { canonical: 'supply chain management', aliases: ['supply chain management', 'supply chain', 'scm', 'سلسلة توريد', 'سلاسل امداد'] },
    { canonical: 'logistics management', aliases: ['logistics management', 'logistics', 'لوجستيات', 'ادارة لوجستية'] },
    { canonical: 'procurement', aliases: ['procurement', 'purchasing', 'sourcing', 'مشتريات'] },
    { canonical: 'inventory management', aliases: ['inventory management', 'inventory control', 'stock management', 'ادارة مخزون'] },
    { canonical: 'warehouse management', aliases: ['warehouse management', 'wms', 'warehouse operations', 'ادارة مستودعات'] },
    { canonical: 'transportation management', aliases: ['transportation management', 'fleet management', 'ادارة نقل'] },
    { canonical: 'freight forwarding', aliases: ['freight forwarding', 'freight', 'شحن'] },
    { canonical: 'customs clearance', aliases: ['customs clearance', 'تخليص جمركي'] },
    { canonical: 'demand planning', aliases: ['demand planning', 'تخطيط طلب'] },
    { canonical: 'production planning', aliases: ['production planning', 'تخطيط انتاج'] },
    { canonical: 'manufacturing operations', aliases: ['manufacturing', 'manufacturing operations', 'تصنيع'] },
    { canonical: 'quality assurance', aliases: ['quality assurance', 'qa', 'ضمان جودة'] },
    { canonical: 'quality control', aliases: ['quality control', 'qc', 'مراقبة جودة'] },
    { canonical: 'iso 9001', aliases: ['iso 9001', 'quality management system', 'qms'] },
    { canonical: 'continuous improvement', aliases: ['continuous improvement', 'kaizen', 'تحسين مستمر'] },
    { canonical: 'supply chain optimization', aliases: ['supply chain optimization'] },

    // ── Engineering (Civil, Mechanical, Electrical) ─────────────────────────
    { canonical: 'civil engineering', aliases: ['civil engineering', 'هندسة مدنية'] },
    { canonical: 'structural engineering', aliases: ['structural engineering', 'هندسة انشائية'] },
    { canonical: 'construction management', aliases: ['construction management', 'ادارة تشييد'] },
    { canonical: 'autocad', aliases: ['autocad', 'cad', 'اوتوكاد'] },
    { canonical: 'revit', aliases: ['revit'] },
    { canonical: 'bim', aliases: ['bim', 'building information modeling'] },
    { canonical: 'quantity surveying', aliases: ['quantity surveying', 'qs', 'حصر كميات'] },
    { canonical: 'mechanical engineering', aliases: ['mechanical engineering', 'هندسة ميكانيكية'] },
    { canonical: 'hvac', aliases: ['hvac', 'heating, ventilation, and air conditioning'] },
    { canonical: 'solidworks', aliases: ['solidworks'] },
    { canonical: 'ansys', aliases: ['ansys'] },
    { canonical: 'electrical engineering', aliases: ['electrical engineering', 'هندسة كهربائية'] },
    { canonical: 'power systems', aliases: ['power systems', 'انظمة طاقة'] },
    { canonical: 'plc programming', aliases: ['plc', 'programmable logic controller'] },
    { canonical: 'scada', aliases: ['scada'] },
    { canonical: 'industrial engineering', aliases: ['industrial engineering', 'هندسة صناعية'] },
    { canonical: 'process engineering', aliases: ['process engineering', 'chemical engineering', 'هندسة عمليات'] },
    { canonical: 'petroleum engineering', aliases: ['petroleum engineering', 'oil & gas', 'هندسة بترول'] },
    { canonical: 'health and safety (hse)', aliases: ['hse', 'health and safety', 'osha', 'nebosh', 'صحة وسلامة مهنية'] },

    // ── Healthcare & Medical ────────────────────────────────────────────────
    { canonical: 'nursing', aliases: ['nursing', 'registered nurse', 'rn', 'تمريض'] },
    { canonical: 'patient care', aliases: ['patient care', 'رعاية مرضى'] },
    { canonical: 'medical terminology', aliases: ['medical terminology', 'مصطلحات طبية'] },
    { canonical: 'clinical research', aliases: ['clinical research', 'clinical trials', 'ابحاث سريرية'] },
    { canonical: 'pharmacovigilance', aliases: ['pharmacovigilance', 'dv', 'drug safety', 'تيقظ دوائي'] },
    { canonical: 'healthcare administration', aliases: ['healthcare administration', 'hospital management', 'ادارة مستشفيات'] },
    { canonical: 'medical billing', aliases: ['medical billing', 'medical coding', 'فوترة طبية'] },
    { canonical: 'electronic health records', aliases: ['ehr', 'emr', 'electronic medical records', 'سجلات طبية الكترونية'] },
    { canonical: 'public health', aliases: ['public health', 'صحة عامة'] },
    { canonical: 'pharmacy', aliases: ['pharmacy', 'صيدلة'] },
    { canonical: 'radiology', aliases: ['radiology', 'اشعة'] },
    { canonical: 'dentistry', aliases: ['dentistry', 'طب اسنان'] },

    // ── Design, Media & Creative ────────────────────────────────────────────
    { canonical: 'graphic design', aliases: ['graphic design', 'تصميم جرافيك'] },
    { canonical: 'adobe photoshop', aliases: ['photoshop', 'adobe photoshop', 'فوتوشوب'] },
    { canonical: 'adobe illustrator', aliases: ['illustrator', 'adobe illustrator', 'اليستريتور'] },
    { canonical: 'adobe indesign', aliases: ['indesign', 'adobe indesign', 'انديزاين'] },
    { canonical: 'ui/ux design', aliases: ['ui/ux', 'ui design', 'ux design', 'user interface', 'user experience', 'تصميم واجهات'] },
    { canonical: 'figma', aliases: ['figma', 'فيجما'] },
    { canonical: 'sketch', aliases: ['sketch'] },
    { canonical: 'adobe xd', aliases: ['adobe xd', 'xd'] },
    { canonical: 'invision', aliases: ['invision'] },
    { canonical: 'wireframing', aliases: ['wireframing', 'prototyping', 'نماذج مبدئية'] },
    { canonical: 'video editing', aliases: ['video editing', 'مونتاج'] },
    { canonical: 'adobe premiere pro', aliases: ['premiere pro', 'adobe premiere', 'بريمير'] },
    { canonical: 'adobe after effects', aliases: ['after effects', 'adobe after effects', 'افتر افكتس'] },
    { canonical: 'final cut pro', aliases: ['final cut pro', 'final cut'] },
    { canonical: 'animation', aliases: ['animation', 'motion graphics', 'رسوم متحركة'] },
    { canonical: '3d modeling', aliases: ['3d modeling', 'تصميم ثلاثي الابعاد'] },
    { canonical: 'blender', aliases: ['blender'] },
    { canonical: 'maya', aliases: ['maya', 'autodesk maya'] },
    { canonical: 'cinema 4d', aliases: ['cinema 4d', 'c4d'] },
    { canonical: 'copywriting', aliases: ['copywriting', 'كتابة إعلانية'] },
    { canonical: 'content writing', aliases: ['content writing', 'content creation', 'كتابة محتوى'] },
    { canonical: 'technical writing', aliases: ['technical writing', 'كتابة تقنية'] },
    { canonical: 'translation', aliases: ['translation', 'localization', 'ترجمة'] },
    { canonical: 'photography', aliases: ['photography', 'تصوير فوتوغرافي'] },

    // ── Soft Skills & Core Competencies ─────────────────────────────────────
    { canonical: 'communication', aliases: ['communication', 'communication skills', 'verbal communication', 'written communication', 'تواصل', 'مهارات تواصل'] },
    { canonical: 'teamwork', aliases: ['teamwork', 'team player', 'collaboration', 'عمل جماعي', 'العمل ضمن فريق'] },
    { canonical: 'problem solving', aliases: ['problem solving', 'problem-solving', 'troubleshooting', 'حل مشكلات'] },
    { canonical: 'critical thinking', aliases: ['critical thinking', 'analytical skills', 'تفكير نقدي', 'تفكير تحليلي'] },
    { canonical: 'leadership', aliases: ['leadership', 'team leadership', 'قيادة', 'مهارات قيادية'] },
    { canonical: 'time management', aliases: ['time management', 'prioritization', 'ادارة وقت'] },
    { canonical: 'adaptability', aliases: ['adaptability', 'flexibility', 'مرونة', 'تكيف'] },
    { canonical: 'creativity', aliases: ['creativity', 'innovation', 'ابداع', 'ابتكار'] },
    { canonical: 'emotional intelligence', aliases: ['emotional intelligence', 'eq', 'ذكاء عاطفي'] },
    { canonical: 'attention to detail', aliases: ['attention to detail', 'detail oriented', 'دقة', 'انتباه للتفاصيل'] },
    { canonical: 'conflict resolution', aliases: ['conflict resolution', 'negotiation', 'حل نزاعات', 'تفاوض'] },
    { canonical: 'decision making', aliases: ['decision making', 'اتخاذ قرارات'] },
    { canonical: 'customer orientation', aliases: ['customer orientation', 'client focus', 'توجيه للعميل'] },
    { canonical: 'work ethic', aliases: ['work ethic', 'dependability', 'reliability', 'اخلاقيات عمل'] },
    { canonical: 'multitasking', aliases: ['multitasking', 'تعدد مهام'] },
    { canonical: 'presentation skills', aliases: ['presentation skills', 'public speaking', 'مهارات عرض'] },
    { canonical: 'presentation', aliases: ['presentation', 'العروض التقديمية'] }

];

const CANONICAL_BY_ALIAS = new Map<string, string>();

function normalizeSkillText(value: string): string {
    return String(value || '')
        .normalize('NFKC') // Convert Arabic Presentation Forms to standard Arabic
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF\s+#./_-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

for (const entry of ONTOLOGY) {
    const canonical = normalizeSkillText(entry.canonical);
    if (canonical) {
        CANONICAL_BY_ALIAS.set(canonical, entry.canonical);
    }
    for (const alias of entry.aliases) {
        const key = normalizeSkillText(alias);
        if (!key) continue;
        CANONICAL_BY_ALIAS.set(key, entry.canonical);
    }
}

export function canonicalizeSkill(skill: string): string {
    const normalized = normalizeSkillText(skill);
    if (!normalized) return '';
    return CANONICAL_BY_ALIAS.get(normalized) || normalized;
}

// Jaro-Winkler distance calculation
function jaroWinkler(s1: string, s2: string): number {
    if (s1 === s2) return 1.0;
    const len1 = s1.length;
    const len2 = s2.length;
    if (len1 === 0 || len2 === 0) return 0.0;
    const matchDistance = Math.floor(Math.max(len1, len2) / 2) - 1;
    const s1Matches = new Array(len1).fill(false);
    const s2Matches = new Array(len2).fill(false);
    let matches = 0;
    for (let i = 0; i < len1; i++) {
        const start = Math.max(0, i - matchDistance);
        const end = Math.min(i + matchDistance + 1, len2);
        for (let j = start; j < end; j++) {
            if (s2Matches[j]) continue;
            if (s1[i] !== s2[j]) continue;
            s1Matches[i] = true;
            s2Matches[j] = true;
            matches++;
            break;
        }
    }
    if (matches === 0) return 0.0;
    let t = 0;
    let k = 0;
    for (let i = 0; i < len1; i++) {
        if (!s1Matches[i]) continue;
        while (!s2Matches[k]) k++;
        if (s1[i] !== s2[k]) t++;
        k++;
    }
    t /= 2.0;
    const jaro = ((matches / len1) + (matches / len2) + ((matches - t) / matches)) / 3.0;
    let prefix = 0;
    for (let i = 0; i < Math.min(4, Math.min(len1, len2)); i++) {
        if (s1[i] === s2[i]) prefix++;
        else break;
    }
    return jaro + prefix * 0.1 * (1.0 - jaro);
}

/** Returns the canonical skill name ONLY if the skill exists in the ontology, otherwise null. */
export function lookupSkill(skill: string): string | null {
    const normalized = normalizeSkillText(skill);
    if (!normalized) return null;
    const exact = CANONICAL_BY_ALIAS.get(normalized);
    if (exact) return exact;

    // Fuzzy matching fallback for minor typos (e.g., "javascrpt" -> "javascript")
    if (normalized.length > 3) {
        let bestMatch: string | null = null;
        let bestScore = 0;
        
        for (const [alias, canonical] of CANONICAL_BY_ALIAS.entries()) {
            // Optimization: Skip vastly different lengths
            if (Math.abs(alias.length - normalized.length) > 3) continue;

            const score = jaroWinkler(normalized, alias);
            if (score > bestScore) {
                bestScore = score;
                bestMatch = canonical;
            }
        }
        
        // 0.92 is a strict threshold to avoid false positives (e.g. Cairo != C#)
        if (bestScore > 0.92 && bestMatch) {
            return bestMatch;
        }
    }
    
    return null;
}

export function canonicalizeSkills(skills: string[]): string[] {
    const output: string[] = [];
    const seen = new Set<string>();
    for (const skill of skills || []) {
        const canonical = canonicalizeSkill(skill);
        if (!canonical) continue;
        const key = normalizeSkillText(canonical);
        if (seen.has(key)) continue;
        seen.add(key);
        output.push(canonical);
    }
    return output;
}

export function getSkillOntologyEntries(): SkillOntologyEntry[] {
    return ONTOLOGY.map((entry) => ({
        canonical: entry.canonical,
        aliases: [...entry.aliases],
    }));
}

/**
 * Register a new skill at runtime (in-memory only).
 * Used by NVIDIA feedback loop: when AI confirms a skill, we add it here
 * so future analyses recognize it locally without needing another API call.
 * This saves tokens and money on every subsequent analysis.
 */
export function registerSkill(canonical: string, aliases?: string[]): boolean {
    const normCanonical = normalizeSkillText(canonical);
    if (!normCanonical || normCanonical.length < 2) return false;

    // Already known? Skip.
    if (CANONICAL_BY_ALIAS.has(normCanonical)) return false;

    // Register the canonical form
    CANONICAL_BY_ALIAS.set(normCanonical, canonical);

    // Register any aliases
    if (aliases && aliases.length > 0) {
        for (const alias of aliases) {
            const normAlias = normalizeSkillText(alias);
            if (normAlias && normAlias.length >= 2 && !CANONICAL_BY_ALIAS.has(normAlias)) {
                CANONICAL_BY_ALIAS.set(normAlias, canonical);
            }
        }
    }

    console.log(`[ONTOLOGY] Registered new skill: "${canonical}" (${(aliases || []).length} aliases)`);
    return true;
}