import type { Lang } from "@/lib/letter";

export type UiCopy = {
  kicker: string;
  title: string;
  lede: string;
  language: string;
  english: string;
  portuguese: string;
  roleSection: string;
  company: string;
  companyPlaceholder: string;
  companyHint: string;
  jobTitle: string;
  jobPlaceholder: string;
  greeting: string;
  greetingTeam: string;
  greetingPerson: string;
  recipient: string;
  recipientPlaceholder: string;
  addressAs: string;
  addressNeutral: string;
  addressFeminine: string;
  addressMasculine: string;
  emphasis: string;
  balanced: string;
  balancedHelp: string;
  platform: string;
  platformHelp: string;
  trajectory: string;
  trajectoryHelp: string;
  floor: string;
  floorHelp: string;
  arrangement: string;
  open: string;
  remote: string;
  hybrid: string;
  onsite: string;
  why: string;
  whyPlaceholder: string;
  copy: string;
  copied: string;
  print: string;
  reset: string;
  words: string;
  fits: string;
  overflows: string;
  missingCompany: string;
  sourcesTitle: string;
  sourcesBody: string;
};

export const UI: Record<Lang, UiCopy> = {
  en: {
    kicker: "Cover letter",
    title: "A letter that can go out with the CV.",
    lede: "What you send is a one-page PDF, the same way you send a CV. This page only tailors the wording. Set the role, then use Print or PDF.",
    language: "Language",
    english: "English",
    portuguese: "Português",
    roleSection: "The role",
    company: "Company",
    companyPlaceholder: "Company",
    companyHint: "Leave this blank and the letter still reads as a master version.",
    jobTitle: "Job title",
    jobPlaceholder: "Software Engineer",
    greeting: "Greeting",
    greetingTeam: "Hiring team",
    greetingPerson: "A named person",
    recipient: "Name",
    recipientPlaceholder: "Hiring manager",
    addressAs: "In Portuguese, address them as",
    addressNeutral: "Prezado(a)",
    addressFeminine: "Prezada",
    addressMasculine: "Prezado",
    emphasis: "Emphasis",
    balanced: "Balanced",
    balancedHelp: "The cloud record first, then the path that led there.",
    platform: "Platform",
    platformHelp: "Aurora, Step Functions, access control, and release artifacts.",
    trajectory: "Trajectory",
    trajectoryHelp: "The Cruzeiro plant first, then the engineering proof.",
    floor: "Mention the shop floor",
    floorHelp:
      "Production, wheel painting, and first place in the 2023 Maxion Team Awards. That is on your LinkedIn. The short CV leaves those years out.",
    arrangement: "Working arrangement",
    open: "Open",
    remote: "Remote",
    hybrid: "Hybrid",
    onsite: "On-site",
    why: "Why this company",
    whyPlaceholder: "Optional. One or two sentences, in this language.",
    copy: "Copy letter",
    copied: "Copied",
    print: "Print or PDF",
    reset: "Reset",
    words: "words",
    fits: "Fits on one A4 page.",
    overflows: "This version runs past one page. Shorten the company note, or switch emphasis.",
    missingCompany: "Add a company before you send it.",
    sourcesTitle: "What the letter is allowed to say",
    sourcesBody:
      "The engineering record comes from your CV. The shop-floor team and the 2023 award come from your public LinkedIn. There is no figure here that you have not already published. The letter is written for an application outside your current team, so it names Encora and Coforge as the places the work happened.",
  },
  pt: {
    kicker: "Carta de apresentação",
    title: "Uma carta que pode seguir com o currículo.",
    lede: "O que se envia é um PDF de uma página, como o currículo. Esta página só ajusta o texto. Defina a vaga e use Imprimir ou PDF.",
    language: "Idioma",
    english: "English",
    portuguese: "Português",
    roleSection: "A vaga",
    company: "Empresa",
    companyPlaceholder: "Empresa",
    companyHint: "Deixe em branco e a carta ainda funciona como versão-matriz.",
    jobTitle: "Cargo",
    jobPlaceholder: "Engenheiro de Software",
    greeting: "Saudação",
    greetingTeam: "Equipe de seleção",
    greetingPerson: "Uma pessoa",
    recipient: "Nome",
    recipientPlaceholder: "Quem seleciona",
    addressAs: "Tratar por",
    addressNeutral: "Prezado(a)",
    addressFeminine: "Prezada",
    addressMasculine: "Prezado",
    emphasis: "Ênfase",
    balanced: "Equilíbrio",
    balancedHelp: "Primeiro o histórico em nuvem, depois o caminho até aqui.",
    platform: "Plataforma",
    platformHelp: "Aurora, Step Functions, controle de acesso e artefatos de release.",
    trajectory: "Trajetória",
    trajectoryHelp: "Primeiro a planta de Cruzeiro, depois a prova de engenharia.",
    floor: "Mencionar o chão de fábrica",
    floorHelp:
      "Produção, pintura de rodas e o primeiro lugar no Maxion Team Awards 2023. Isso está no LinkedIn. O CV curto deixa esses anos de fora.",
    arrangement: "Regime de trabalho",
    open: "Aberto",
    remote: "Remoto",
    hybrid: "Híbrido",
    onsite: "Presencial",
    why: "Por que esta empresa",
    whyPlaceholder: "Opcional. Uma ou duas frases, neste idioma.",
    copy: "Copiar carta",
    copied: "Copiada",
    print: "Imprimir ou PDF",
    reset: "Redefinir",
    words: "palavras",
    fits: "Cabe numa página A4.",
    overflows: "Esta versão passa de uma página. Encurte a nota sobre a empresa ou troque a ênfase.",
    missingCompany: "Inclua a empresa antes de enviar.",
    sourcesTitle: "O que a carta pode afirmar",
    sourcesBody:
      "O histórico de engenharia vem do seu CV. O time de chão de fábrica e o prêmio de 2023 vêm do LinkedIn público. Não há número aqui que você já não tenha publicado. A carta é para uma candidatura fora do time atual, então cita Encora e Coforge como os lugares onde o trabalho aconteceu.",
  },
};
