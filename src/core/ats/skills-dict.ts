// Dicionário de termos que filtros ATS costumam procurar, para a análise local (grátis, sem IA).
// Formato: "termo|alias|alias". O primeiro é o nome exibido. Busca sem acento e sem diferenciar maiúsculas.
import type { JobKeyword } from "./keywords";

const RAW: Record<NonNullable<JobKeyword["kind"]>, string[]> = {
  hard: [
    "JavaScript|JS", "TypeScript|TS", "Python", "Java", "Kotlin", "Swift", "Objective-C", "C#|csharp", "C++", "Linguagem C|C language|ANSI C", "Go|Golang", "Rust", "Ruby", "PHP",
    "Scala", "Elixir", "Linguagem R|R language|RStudio", "MATLAB", "Dart", "Lua", "Perl", "COBOL", "ABAP", "VBA", "Shell Script|bash|shell", "PowerShell", "SQL", "PL/SQL", "T-SQL",
    "NoSQL", "GraphQL", "REST|RESTful|API REST|APIs REST", "gRPC", "SOAP", "HTML|HTML5", "CSS|CSS3", "Sass|SCSS", "Tailwind|TailwindCSS",
    "React|React.js|ReactJS", "React Native", "Next.js|NextJS", "Angular", "Vue|Vue.js|VueJS", "Nuxt", "Svelte", "jQuery", "Redux", "Node.js|NodeJS|Node",
    "Express", "NestJS", "Django", "Flask", "FastAPI", "Spring|Spring Boot", "Quarkus", ".NET|dotnet|.NET Core|ASP.NET", "Laravel", "Symfony", "Rails|Ruby on Rails",
    "Flutter", "Android", "iOS", "Electron", "Microsserviços|microservices|microsservicos|micro serviços", "Mensageria|messaging", "Kafka|Apache Kafka", "RabbitMQ",
    "Testes automatizados|automated tests|automação de testes|test automation", "Testes unitários|unit tests|testes unitarios", "TDD", "BDD", "Jest", "Cypress", "Selenium",
    "Playwright", "JUnit", "PyTest", "Clean Code", "Clean Architecture|arquitetura limpa", "SOLID", "Design Patterns|padrões de projeto", "DDD", "Orientação a objetos|POO|OOP",
    "Machine Learning|aprendizado de máquina|ML", "Deep Learning", "Inteligência Artificial|IA|AI|artificial intelligence", "LLM|LLMs", "NLP|PLN|processamento de linguagem natural",
    "Data Science|ciência de dados", "Engenharia de dados|data engineering", "ETL|ELT", "Data Warehouse|DW", "Data Lake", "Big Data", "Spark|Apache Spark|PySpark", "Hadoop",
    "Airflow|Apache Airflow", "dbt", "Pandas", "NumPy", "scikit-learn|sklearn", "TensorFlow", "PyTorch", "Estatística|statistics", "Modelagem de dados|data modeling|modelagem dimensional",
    "Análise de dados|data analysis|análise de dados", "BI|Business Intelligence", "Segurança da informação|information security|cybersecurity|cibersegurança", "OWASP", "Pentest",
    "Redes|networking", "Linux", "Windows Server", "Infraestrutura|infrastructure", "Observabilidade|observability", "SRE", "Alta disponibilidade|high availability",
    "UX|User Experience|experiência do usuário", "UI|User Interface", "Design System", "Prototipação|prototyping|protótipos", "Pesquisa com usuários|user research",
    "Acessibilidade|accessibility|WCAG", "SEO", "SEM", "Mídia paga|paid media|tráfego pago", "Marketing digital|digital marketing", "Inbound Marketing", "Growth|growth marketing",
    "CRM", "Copywriting", "Branding", "E-commerce|ecommerce", "Contabilidade|accounting", "Auditoria|audit", "Controladoria|controllership", "Fluxo de caixa|cash flow",
    "Conciliação bancária|conciliação|bank reconciliation", "Contas a pagar|accounts payable", "Contas a receber|accounts receivable", "Faturamento|billing|invoicing",
    "Planejamento financeiro|financial planning|FP&A", "Orçamento|budget|budgeting", "Análise financeira|financial analysis", "IFRS", "Tributário|fiscal|tax",
    "Departamento pessoal|DP|folha de pagamento|payroll", "Recrutamento e seleção|recruitment|recrutamento|R&S", "Treinamento e desenvolvimento|T&D",
    "Logística|logistics", "Supply Chain|cadeia de suprimentos", "Compras|procurement|purchasing", "Estoque|inventory|gestão de estoque", "Lean|Lean Manufacturing",
    "Six Sigma|Seis Sigma", "Gestão de projetos|project management|gerenciamento de projetos", "Gestão de produtos|product management", "Gestão de pessoas|people management",
    "Vendas|sales", "Vendas B2B|B2B", "B2C", "Prospecção|prospecting|prospeccao", "Negociação|negotiation|negociacao", "Atendimento ao cliente|customer service|atendimento",
    "Customer Success|CS|sucesso do cliente", "Pós-venda|after sales", "Telemarketing|televendas", "Key Account|KAM|grandes contas",
    "LGPD|GDPR|proteção de dados", "Compliance", "Jurídico|legal department", "Direito|law",
  ],
  tool: [
    "AWS|Amazon Web Services", "Azure|Microsoft Azure", "GCP|Google Cloud|Google Cloud Platform", "Docker", "Kubernetes|K8s", "Terraform", "Ansible", "Helm", "OpenShift",
    "Jenkins", "GitHub Actions", "GitLab CI|GitLab", "CI/CD|integração contínua|continuous integration|entrega contínua", "Git", "GitHub", "Bitbucket", "SonarQube|Sonar",
    "Prometheus", "Grafana", "Datadog", "New Relic", "Elasticsearch|Elastic|ELK", "Splunk", "PostgreSQL|Postgres", "MySQL", "SQL Server|MSSQL", "Oracle", "MongoDB|Mongo",
    "Redis", "Cassandra", "DynamoDB", "Firebase", "Supabase", "Snowflake", "BigQuery", "Redshift", "Databricks", "Power BI|PowerBI", "Tableau", "Looker", "Qlik|QlikView|Qlik Sense",
    "Metabase", "Excel|Microsoft Excel|Excel avançado", "Google Sheets|planilhas Google", "Pacote Office|Microsoft Office|MS Office|Office 365", "Power Apps", "Power Automate",
    "SAP", "SAP FI", "SAP MM", "SAP SD", "TOTVS|Protheus", "Oracle ERP", "ERP", "Salesforce", "HubSpot", "RD Station", "Pipedrive", "Zendesk", "Jira", "Confluence", "Trello",
    "Asana", "Notion", "Figma", "Adobe XD", "Photoshop", "Illustrator", "InDesign", "After Effects", "Premiere", "Canva", "Google Analytics|GA4", "Google Ads", "Meta Ads|Facebook Ads",
    "Google Tag Manager|GTM", "WordPress", "Shopify", "VTEX", "Magento", "Postman", "Swagger|OpenAPI", "Linux", "Nginx", "Apache", "Vercel", "Heroku", "Kafka",
    "AutoCAD", "SolidWorks", "Revit", "SketchUp", "Primavera|Primavera P6", "MS Project|Microsoft Project",
  ],
  cert: [
    "PMP", "CAPM", "Scrum Master|CSM|PSM", "PSPO|CSPO|Product Owner certificado", "ITIL", "COBIT", "AWS Certified|certificação AWS", "Azure Certified|AZ-900|AZ-104|AZ-204",
    "Google Cloud Certified", "CKA|CKAD", "CISSP", "CEH", "CompTIA|Security+", "Six Sigma Green Belt|Green Belt", "Black Belt", "CPA-10", "CPA-20", "CEA", "CFP", "CFA",
    "CRC", "OAB", "CREA", "CNH|carteira de habilitação|habilitação", "TOEFL", "IELTS",
  ],
  domain: [
    "Fintech", "Banco|bancário|banking", "Meios de pagamento|payments|pagamentos", "Seguros|insurance", "Varejo|retail", "Saúde|healthcare|health", "Educação|education|edtech",
    "Agronegócio|agro|agribusiness", "Indústria|industrial|manufatura|manufacturing", "Telecom|telecomunicações", "Energia|energy", "Óleo e gás|oil and gas", "Construção civil|construction",
    "Mercado financeiro|financial market", "Investimentos|investments", "Crédito|credit", "SaaS", "Marketplace", "Startup", "Consultoria|consulting",
  ],
  title: [
    "Desenvolvedor|developer|programador", "Engenheiro de software|software engineer", "Full Stack|fullstack", "Front-end|frontend|front end", "Back-end|backend|back end",
    "Mobile", "DevOps", "Cientista de dados|data scientist", "Engenheiro de dados|data engineer", "Analista de dados|data analyst", "Analista de BI|BI analyst",
    "Product Manager|PM|gerente de produto", "Product Owner|PO", "Scrum Master", "Tech Lead|líder técnico", "Arquiteto de software|software architect", "QA|Quality Assurance|analista de testes",
    "Designer", "UX Designer", "UI Designer", "Product Designer", "Analista de sistemas|systems analyst", "Analista financeiro|financial analyst", "Analista contábil|contador|accountant",
    "Analista de marketing|marketing analyst", "Analista de RH|HR analyst", "Analista de logística", "Vendedor|sales representative|executivo de vendas|account executive",
    "SDR", "BDR", "Gerente|manager", "Coordenador|coordinator", "Supervisor", "Diretor|director", "Estagiário|estágio|intern|internship", "Trainee",
    "Júnior|junior|Jr", "Pleno|mid-level", "Sênior|senior|Sr", "Especialista|specialist",
  ],
  soft: [
    "Comunicação|communication|boa comunicação", "Liderança|leadership", "Trabalho em equipe|teamwork|trabalhar em equipe", "Proatividade|proativo|proactive|proatividade",
    "Resolução de problemas|problem solving|resolver problemas", "Pensamento analítico|analytical thinking|perfil analítico|analytical", "Organização|organized|organizado",
    "Autonomia|autonomous|autônomo", "Adaptabilidade|adaptability|flexibilidade", "Negociação", "Relacionamento interpessoal|interpersonal", "Visão de negócio|business acumen",
    "Foco no cliente|customer focus|customer centric", "Gestão do tempo|time management", "Criatividade|creativity|criativo", "Inglês|English|idioma inglês",
    "Inglês fluente|fluent English|inglês avançado|advanced English", "Espanhol|Spanish", "Metodologias ágeis|agile|ágil|metodologia ágil", "Scrum", "Kanban",
  ],
};

export interface DictTerm { term: string; aliases: string[]; kind: NonNullable<JobKeyword["kind"]> }

const seen = new Set<string>();
/** Sem repetição: o primeiro tipo em que o termo aparece vale. */
export const SKILLS: DictTerm[] = (Object.entries(RAW) as [DictTerm["kind"], string[]][]).flatMap(([kind, list]) =>
  list.map((line) => { const [term, ...aliases] = line.split("|"); return { term, aliases, kind }; }))
  .filter((d) => { const k = d.term.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
