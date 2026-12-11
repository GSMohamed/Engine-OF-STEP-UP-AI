
const fs = require('fs');
const file = 'tracks_data.json';
const data = JSON.parse(fs.readFileSync(file, 'utf-8'));

const updates = {
  'Frontend Developer': {
    keywords: [
      'HTML5', 'CSS3', 'JavaScript (ES6+)', 'TypeScript', 'React.js', 'Next.js', 'Vue.js', 'Angular',
      'State Management', 'Redux', 'Zustand', 'Context API', 'Tailwind CSS', 'SASS / SCSS', 'Bootstrap',
      'Material-UI', 'Styled Components', 'REST APIs', 'GraphQL', 'Apollo', 'Vite', 'Webpack', 'Babel',
      'Jest', 'React Testing Library', 'Cypress', 'Playwright', 'Git & GitHub', 'CI/CD', 'Responsive Design',
      'Mobile-First Design', 'Web Accessibility (a11y)', 'WCAG', 'Web Performance', 'Core Web Vitals',
      'SEO Basics', 'Progressive Web Apps (PWA)', 'WebSockets', 'DOM Manipulation', 'NPM/Yarn', 'ESLint',
      'Prettier', 'Figma (Developer Handoff)', 'Problem Solving', 'Agile/Scrum', 'Cross-browser Compatibility'
    ],
    jds: [
      {
        title: 'Junior Frontend Developer',
        seniority_level: 'Junior',
        text: 'We are seeking a motivated Junior Frontend Developer to join our growing engineering team. In this role, you will be responsible for translating UI/UX design wireframes to actual code that will produce visual elements of the application. You will work closely with the UI/UX designer and bridge the gap between graphical design and technical implementation, taking an active role on both sides and defining how the application looks as well as how it works.\n\nKey Responsibilities:\n- Develop new user-facing features using HTML, CSS, and modern JavaScript frameworks (like React or Vue).\n- Build reusable code and libraries for future use.\n- Ensure the technical feasibility of UI/UX designs.\n- Optimize application for maximum speed and scalability.\n\nRequirements:\n- 0-2 years of experience in web development.\n- Solid understanding of web markup, including HTML5, CSS3.\n- Basic understanding of server-side CSS pre-processing platforms, such as LESS and SASS.\n- Familiarity with version control tools like Git.'
      },
      {
        title: 'Frontend Developer',
        seniority_level: 'Mid',
        text: 'We are looking for an experienced Frontend Developer to architect and build the client-side of our web applications. You will collaborate with cross-functional teams to define, design, and ship new features. The ideal candidate has a deep understanding of JavaScript, React, and modern web architectures, and is passionate about delivering exceptional user experiences.\n\nKey Responsibilities:\n- Lead the development of scalable and responsive web applications.\n- Collaborate with backend engineers to integrate RESTful APIs and GraphQL endpoints.\n- Implement robust state management solutions using Redux, Zustand, or Context API.\n- Mentor junior developers and participate in code reviews to maintain code quality.\n\nRequirements:\n- 2-5 years of professional frontend development experience.\n- Strong proficiency in JavaScript/TypeScript, DOM manipulation, and the JavaScript object model.\n- Experience with popular React.js workflows (such as Flux or Redux) and data structure libraries.\n- Familiarity with modern front-end build pipelines and tools (Vite, Webpack).'
      },
      {
        title: 'Senior Frontend Engineer',
        seniority_level: 'Senior',
        text: 'We are hiring a Senior Frontend Engineer to take technical ownership of our core user interfaces. You will drive architectural decisions, establish best practices, and lead the frontend engineering strategy. You will tackle complex performance challenges and build highly interactive, accessible, and resilient web applications that serve millions of users.\n\nKey Responsibilities:\n- Architect, design, and implement complex frontend systems and micro-frontends.\n- Establish and enforce coding standards, accessibility guidelines (WCAG), and testing strategies (Jest, Cypress).\n- Optimize Web Vitals (LCP, FID, CLS) and ensure optimal rendering performance across devices.\n- Work closely with Product and Design leadership to define technical roadmaps.\n\nRequirements:\n- 5+ years of experience in frontend engineering, with a proven track record of shipping complex applications.\n- Expert-level knowledge of React, Next.js, and TypeScript.\n- Deep understanding of browser internals, rendering cycles, and memory management.\n- Strong leadership skills with experience mentoring teams and leading technical initiatives.'
      }
    ]
  },
  'Backend Developer': {
    keywords: [
      'Node.js', 'Express.js', 'NestJS', 'Python', 'Django', 'FastAPI', 'Java', 'Spring Boot', 'C#', '.NET',
      'Go (Golang)', 'Ruby on Rails', 'PHP', 'Laravel', 'REST APIs', 'GraphQL', 'gRPC', 'Microservices',
      'System Design', 'Relational Databases', 'PostgreSQL', 'MySQL', 'NoSQL', 'MongoDB', 'Redis',
      'Elasticsearch', 'Caching Strategies', 'Message Brokers', 'RabbitMQ', 'Kafka', 'Docker', 'Kubernetes',
      'AWS', 'Azure', 'GCP', 'Linux', 'Bash Scripting', 'Git', 'CI/CD pipelines', 'OAuth2', 'JWT',
      'WebSockets', 'TDD', 'Jest', 'Mocha', 'PyTest', 'Performance Optimization', 'Database Indexing',
      'API Security', 'ORM / Query Builders', 'TypeORM', 'Prisma', 'SQL Tuning'
    ],
    jds: [
      {
        title: 'Junior Backend Developer',
        seniority_level: 'Junior',
        text: 'We are looking for an enthusiastic Junior Backend Developer to assist in building and maintaining our server-side applications. You will work alongside experienced engineers to develop robust APIs, manage database schemas, and ensure seamless integration with our frontend systems.\n\nKey Responsibilities:\n- Assist in developing and maintaining RESTful APIs.\n- Write clean, testable, and efficient code under the guidance of senior developers.\n- Help troubleshoot and debug application issues.\n- Participate in daily stand-ups and sprint planning sessions.\n\nRequirements:\n- 0-2 years of backend development experience.\n- Basic knowledge of backend languages (Node.js, Python, or Java) and frameworks.\n- Understanding of relational databases (SQL) and basic query writing.\n- Familiarity with version control (Git) and basic API concepts.'
      },
      {
        title: 'Backend Engineer',
        seniority_level: 'Mid',
        text: 'We are seeking a skilled Backend Engineer to design and implement scalable server-side logic and database architectures. You will play a key role in developing core business features, optimizing data flow, and ensuring the reliability and security of our systems.\n\nKey Responsibilities:\n- Design, build, and maintain efficient, reusable, and reliable backend code.\n- Integrate user-facing elements developed by frontend developers with server side logic.\n- Design and optimize database schemas, queries, and caching strategies (Redis).\n- Implement secure authentication and authorization systems (OAuth2, JWT).\n\nRequirements:\n- 2-5 years of backend engineering experience.\n- Strong proficiency in building RESTful and/or GraphQL APIs.\n- Solid understanding of database design, ORMs, and performance tuning.\n- Experience with containerization (Docker) and cloud platforms (AWS/GCP).'
      },
      {
        title: 'Senior Backend Engineer',
        seniority_level: 'Senior',
        text: 'We are hiring a Senior Backend Engineer to lead the architecture and development of our distributed systems. You will tackle complex scalability challenges, design microservices, and ensure our infrastructure can handle high traffic volumes efficiently.\n\nKey Responsibilities:\n- Lead the architectural design of microservices and high-throughput APIs.\n- Drive the adoption of best practices in system design, testing, and deployment.\n- Optimize database performance, handle large-scale data migrations, and manage message brokers (Kafka/RabbitMQ).\n- Mentor mid-level engineers and conduct comprehensive architecture reviews.\n\nRequirements:\n- 5+ years of software engineering experience focusing on backend systems.\n- Deep expertise in system design, distributed systems, and microservices architecture.\n- Extensive experience with advanced database concepts (sharding, replication) and caching layers.\n- Proficiency in CI/CD, Kubernetes, and managing cloud-native applications.'
      }
    ]
  },
  'Data Engineer': {
    keywords: [
      'Python', 'SQL', 'Scala', 'Java', 'ETL / ELT', 'Data Pipelines', 'Apache Spark', 'Hadoop',
      'Apache Kafka', 'Apache Airflow', 'dbt (data build tool)', 'Data Warehousing', 'Amazon Redshift',
      'Google BigQuery', 'Snowflake', 'Data Lakes', 'AWS (S3, Glue, EMR)', 'GCP (Dataflow, Dataproc)',
      'Relational Databases', 'PostgreSQL', 'NoSQL', 'Cassandra', 'MongoDB', 'Data Modeling',
      'Star Schema', 'Snowflake Schema', 'Docker', 'Kubernetes', 'CI/CD', 'Git', 'Bash / Shell Scripting',
      'Data Quality', 'Data Governance', 'Terraform', 'Infrastructure as Code', 'Parquet / ORC',
      'Streaming Data', 'Flink', 'REST APIs', 'Cloud Computing', 'Problem Solving', 'Data Architecture'
    ],
    jds: [
      {
        title: 'Junior Data Engineer',
        seniority_level: 'Junior',
        text: 'We are seeking a Junior Data Engineer to help build and maintain our data infrastructure. You will work closely with Data Scientists and Analysts to ensure data is accessible, reliable, and formatted correctly for business intelligence and machine learning purposes.\n\nKey Responsibilities:\n- Assist in developing and maintaining ETL/ELT pipelines.\n- Write SQL queries to extract and transform data from various sources.\n- Monitor data pipeline performance and troubleshoot failures.\n- Support the integration of new data sources into the data warehouse.\n\nRequirements:\n- 0-2 years of experience in data engineering or software development.\n- Strong SQL skills and proficiency in Python.\n- Basic understanding of data warehousing concepts and ETL processes.\n- Familiarity with cloud platforms (AWS, GCP, or Azure) is a plus.'
      },
      {
        title: 'Data Engineer',
        seniority_level: 'Mid',
        text: 'We are looking for a Data Engineer to design, build, and optimize our data pipelines and architecture. You will be responsible for processing large volumes of structured and unstructured data, enabling data-driven decision-making across the organization.\n\nKey Responsibilities:\n- Design and implement robust, scalable ETL/ELT data pipelines using tools like Airflow and dbt.\n- Optimize data models for analytical querying in BigQuery/Snowflake/Redshift.\n- Work with streaming technologies (Kafka) to process real-time data.\n- Implement data quality checks and monitoring systems.\n\nRequirements:\n- 2-5 years of data engineering experience.\n- Proficiency in Python, SQL, and big data processing frameworks (Spark).\n- Hands-on experience with cloud-based data warehouses and data lakes.\n- Experience orchestrating data workflows and managing CI/CD for data pipelines.'
      },
      {
        title: 'Senior Data Engineer',
        seniority_level: 'Senior',
        text: 'We are hiring a Senior Data Engineer to lead our data engineering initiatives and define our overarching data architecture. You will tackle complex data scaling issues, build enterprise-grade data platforms, and mentor a team of talented engineers.\n\nKey Responsibilities:\n- Architect and oversee the implementation of enterprise-wide data lakes, warehouses, and streaming platforms.\n- Define data governance, security standards, and data modeling best practices.\n- Lead the migration and integration of legacy systems into modern cloud-native architectures.\n- Mentor data engineers and collaborate with technical leadership to align data strategy with business goals.\n\nRequirements:\n- 5+ years of experience designing and operating large-scale data infrastructure.\n- Expert-level knowledge of distributed computing (Spark, Flink) and cloud ecosystems.\n- Deep understanding of data modeling, data architecture patterns, and cost optimization.\n- Proven leadership experience in delivering complex data projects from conception to production.'
      }
    ]
  },
  'DevOps Engineer': {
    keywords: [
      'Linux/Unix Administration', 'Bash / Shell Scripting', 'Python', 'Go', 'Git & GitHub/GitLab',
      'CI/CD Pipelines', 'Jenkins', 'GitHub Actions', 'GitLab CI', 'CircleCI', 'Docker', 'Containerization',
      'Kubernetes (K8s)', 'Helm', 'Infrastructure as Code (IaC)', 'Terraform', 'AWS CloudFormation',
      'Configuration Management', 'Ansible', 'Chef', 'Puppet', 'AWS', 'Azure', 'GCP', 'Networking Concepts',
      'DNS', 'TCP/IP', 'Load Balancing', 'Nginx', 'Monitoring & Alerting', 'Prometheus', 'Grafana',
      'Datadog', 'ELK Stack (Elasticsearch, Logstash, Kibana)', 'Security & DevSecOps', 'IAM',
      'Agile/Scrum', 'Site Reliability', 'Incident Management', 'Microservices', 'Serverless (AWS Lambda)',
      'Database Administration Basics'
    ],
    jds: [
      {
        title: 'Junior DevOps Engineer',
        seniority_level: 'Junior',
        text: 'We are looking for a Junior DevOps Engineer to support our software development and deployment processes. You will help automate routine tasks, maintain our CI/CD pipelines, and monitor our staging and production environments to ensure smooth and efficient operations.\n\nKey Responsibilities:\n- Assist in configuring and maintaining CI/CD pipelines.\n- Monitor system performance and troubleshoot basic infrastructure issues.\n- Write scripts (Bash/Python) to automate manual processes.\n- Manage access controls and basic cloud resources under supervision.\n\nRequirements:\n- 0-2 years of experience in IT operations or software development.\n- Basic knowledge of Linux administration and command-line tools.\n- Familiarity with version control (Git) and containerization basics (Docker).\n- Understanding of fundamental cloud concepts (AWS/Azure/GCP).'
      },
      {
        title: 'DevOps Engineer',
        seniority_level: 'Mid',
        text: 'We are seeking a DevOps Engineer to bridge the gap between development and operations. You will build and manage infrastructure as code, optimize deployment workflows, and ensure our cloud environments are secure, scalable, and highly available.\n\nKey Responsibilities:\n- Design, implement, and manage CI/CD pipelines using GitHub Actions or Jenkins.\n- Provision and manage cloud infrastructure using Terraform and Ansible.\n- Deploy and manage containerized applications using Docker and Kubernetes.\n- Implement comprehensive monitoring, logging, and alerting solutions (Prometheus, Grafana, ELK).\n\nRequirements:\n- 2-5 years of DevOps or Cloud Engineering experience.\n- Strong proficiency in Linux, scripting (Python/Bash), and IaC tools.\n- Hands-on experience managing Kubernetes clusters and microservices architectures.\n- Solid understanding of networking, security best practices, and cloud architecture.'
      },
      {
        title: 'Senior DevOps Engineer',
        seniority_level: 'Senior',
        text: 'We are hiring a Senior DevOps Engineer to lead our infrastructure strategy and drive the adoption of DevSecOps practices. You will architect resilient cloud-native environments, establish SRE practices, and mentor engineers to build a culture of automation and continuous improvement.\n\nKey Responsibilities:\n- Architect highly available, fault-tolerant, and secure cloud infrastructure.\n- Lead the migration to modern container orchestration platforms and serverless architectures.\n- Define and enforce disaster recovery strategies, SLA/SLO metrics, and security compliance.\n- Act as an escalation point for critical incidents and lead post-mortem analyses.\n\nRequirements:\n- 5+ years of experience in DevOps, SRE, or Systems Architecture.\n- Deep expertise in Kubernetes administration, Terraform, and advanced cloud architectures.\n- Proven experience designing enterprise-grade CI/CD and observability platforms.\n- Strong leadership skills and experience driving technical transformation across teams.'
      }
    ]
  },
  'Full Stack Developer': {
    keywords: [
      'HTML5', 'CSS3', 'JavaScript (ES6+)', 'TypeScript', 'React.js', 'Next.js', 'Vue.js', 'Angular',
      'Node.js', 'Express.js', 'NestJS', 'Python', 'Django', 'Ruby on Rails', 'PHP', 'Laravel',
      'REST APIs', 'GraphQL', 'Relational Databases', 'PostgreSQL', 'MySQL', 'NoSQL', 'MongoDB', 'Redis',
      'Tailwind CSS', 'SASS / SCSS', 'State Management', 'Git & GitHub', 'Docker', 'CI/CD Pipelines',
      'AWS / GCP / Azure', 'Vercel / Netlify', 'WebSockets', 'Authentication (JWT, OAuth)', 'Microservices',
      'Testing (Jest, Cypress, Mocha)', 'Agile Methodologies', 'System Architecture', 'API Design',
      'Web Performance Optimization', 'Security Best Practices', 'Linux/Unix'
    ],
    jds: [
      {
        title: 'Junior Full Stack Developer',
        seniority_level: 'Junior',
        text: 'We are looking for a Junior Full Stack Developer to help build our web applications from the ground up. You will work on both the frontend interfaces and backend APIs, gaining valuable experience across the entire software stack while collaborating with a supportive engineering team.\n\nKey Responsibilities:\n- Develop user-facing features using HTML, CSS, and modern JavaScript frameworks.\n- Assist in building RESTful APIs and connecting them to frontend components.\n- Write basic SQL queries and interact with databases.\n- Fix bugs and participate in code reviews to improve code quality.\n\nRequirements:\n- 0-2 years of experience in web development.\n- Solid understanding of JavaScript, HTML, and CSS.\n- Basic familiarity with a backend language (Node.js, Python, etc.) and databases.\n- Eagerness to learn new technologies and work across the full stack.'
      },
      {
        title: 'Full Stack Developer',
        seniority_level: 'Mid',
        text: 'We are seeking an experienced Full Stack Developer to build and maintain scalable web applications. You will be responsible for designing architecture, developing APIs, and creating responsive user interfaces, ensuring seamless end-to-end functionality.\n\nKey Responsibilities:\n- Design and implement robust backend services and responsive frontend components.\n- Manage database schemas, data modeling, and optimize application performance.\n- Implement secure authentication, authorization, and data validation.\n- Deploy applications using Docker and manage CI/CD pipelines.\n\nRequirements:\n- 2-5 years of full stack development experience.\n- Proficiency in a modern frontend framework (React, Vue) and backend environment (Node.js, Django).\n- Strong understanding of REST/GraphQL API design and relational/NoSQL databases.\n- Experience with version control, testing frameworks, and cloud deployment.'
      },
      {
        title: 'Senior Full Stack Engineer',
        seniority_level: 'Senior',
        text: 'We are hiring a Senior Full Stack Engineer to lead technical projects and architect complex web systems. You will drive technology choices, establish engineering standards, and build highly performant, scalable applications that deliver immense business value.\n\nKey Responsibilities:\n- Architect end-to-end solutions, from database design to frontend state management.\n- Lead cross-functional projects, breaking down complex requirements into technical tasks.\n- Optimize system performance, handle scalability challenges, and ensure high availability.\n- Mentor junior and mid-level engineers, fostering a culture of technical excellence.\n\nRequirements:\n- 5+ years of experience building and scaling full stack applications.\n- Deep expertise in modern JavaScript/TypeScript ecosystems, system architecture, and cloud platforms.\n- Proven track record of leading technical teams and delivering complex software projects.\n- Strong understanding of DevOps practices, security, and advanced database optimization.'
      }
    ]
  }
};

let count = 0;
data.forEach(track => {
  if (updates[track.track_name]) {
    track.recommendation_keywords = updates[track.track_name].keywords;
    track.job_descriptions = updates[track.track_name].jds;
    count++;
  }
});

fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
console.log('Updated ' + count + ' tracks successfully.');

