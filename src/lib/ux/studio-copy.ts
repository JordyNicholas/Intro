import type { ApplicationLang } from '$lib/domain/application';
import type { CvSectionId } from '$lib/domain/template';

const sectionEn: Record<CvSectionId, string> = {
	summary: 'Summary / Objective',
	experience: 'Experience',
	education: 'Education',
	skills: 'Skills',
	languages: 'Languages',
	links: 'Links',
	leadership: 'Leadership'
};

const previewSectionEn: Record<CvSectionId, string> = {
	summary: 'Summary',
	experience: 'Experience',
	education: 'Education',
	skills: 'Skills',
	languages: 'Languages',
	links: 'Links',
	leadership: 'Leadership'
};

const sectionPt: Record<CvSectionId, string> = {
	summary: 'Resumo',
	experience: 'Experiência',
	education: 'Formação',
	skills: 'Competências',
	languages: 'Idiomas',
	links: 'Links',
	leadership: 'Liderança'
};

const en = {
	updated: 'Updated',
	caution: 'Check',
	issue: 'Issue',
	dismiss: 'Dismiss',
	back: 'Back',
	continue: 'Continue',
	next: 'Next',
	cancel: 'Cancel',
	close: 'Close',
	backToStudio: 'Back to studio',
	leaveProgress: 'Continue and leave this progress behind?',
	errorSurface: {
		showDetails: 'Show details',
		hideDetails: 'Hide details',
		copyDetails: 'Copy details',
		copied: 'Copied',
		nextSteps: 'What to try',
		summaries: {
			unauthorized: 'The provider rejected the key.',
			model_not_found: 'That model id was not found.',
			unreachable: 'Could not reach the provider.',
			external_blocked: 'CLI needs the desktop shell.',
			timeout: 'The connection test timed out.',
			invalid_json: 'The model replied, but not with the ping JSON.',
			schema_invalid: 'The response was not strict JSON.',
			rate_limited: 'The provider rate-limited this request.',
			unsupported: 'This provider is not available here.',
			cli_workspace_trust: 'Cursor CLI needs workspace trust.',
			unknown: 'The connection test did not succeed.'
		},
		expectedLabel: 'Expected:',
		expectedPing: '{"ok":true}',
		receivedLabel: 'Received:',
		steps: {
			unauthorized: [
				'Paste the API key again.',
				'Confirm the key is enabled for this model.',
				'Retest.'
			],
			model_not_found: [
				'Check the model id spelling.',
				'Refresh the model list and pick one that exists.',
				'For Ollama, run ollama pull first.'
			],
			unreachable: [
				'Check the endpoint or CLI binary path.',
				'Confirm the daemon or CLI is running.',
				'Retest.'
			],
			external_blocked: [
				'Use the desktop app — CLI does not run in a plain browser tab.',
				'Or switch to API, Local, or Manual.',
				'Enable allow-external if the prompt leaves this machine.'
			],
			timeout: [
				'Retest — first runs can be slow.',
				'Try a faster model.',
				'Check the network and try again.'
			],
			invalid_json: [
				'Retest after a moment.',
				'Try another model.',
				'Open details for the raw reply.'
			],
			schema_invalid: [
				'Retest after a moment.',
				'Try another model.',
				'Open details for the raw reply.'
			],
			rate_limited: [
				'Wait a moment and retest.',
				'Check the provider quota.',
				'Try a different model if the limit persists.'
			],
			unsupported: ['Pick another provider kind.', 'Check that this CLI is installed.', 'Retest.'],
			cli_workspace_trust: [
				'Update the CLI (it supports --trust).',
				'Or run it once in a terminal and accept the trust prompt.',
				'Retest.'
			],
			unknown: ['Check the connection settings.', 'Open details for the raw error.', 'Retest.']
		}
	},
	chrome: {
		studio: 'Studio',
		applications: 'Applications',
		profile: 'Profile',
		templates: 'Templates',
		navAria: 'Studio',
		lang: 'Lang',
		langAria: 'Studio language',
		changeConnection: 'Change connection',
		configureConnection: 'Configure AI',
		reenterKey: 'Re-enter key',
		studioHome: 'Intro studio home',
		theme: (current: string, extra: string, next: string) =>
			`Theme: ${current}${extra}. Click for ${next}.`
	},
	theme: { system: 'System', light: 'Light', dark: 'Dark' },
	home: {
		title: 'Studio — Intro',
		eyebrow: 'Studio',
		heading: 'Your applications',
		recent: 'Recent',
		connection: (label: string, profile: string) => `Connection: ${label}. Profile: ${profile}.`,
		continueDraft: 'Continue draft',
		newApplication: 'New application',
		browseTemplates: 'Browse templates',
		importFirst: 'Import profile first',
		empty:
			'No applications yet. Import a profile (or load the John Doe sample), pick a template, then target a job.',
		goToProfile: 'Go to Profile',
		approvedFacts: (n: number) => `${n} approved facts`,
		noProfile: 'No profile yet',
		unnamed: 'Profile draft (unnamed)'
	},
	documentImport: {
		document_too_large: 'The document is too large to import. Use a file up to 8 MiB.',
		document_transport_limit:
			'The file exceeds this installation’s upload limit. Use a smaller export.',
		document_page_limit: 'The PDF has more than 20 pages. Upload a shorter export.',
		document_content_limit:
			'The document exceeds the content limits. Use a simpler export or paste the text.',
		document_upload_timeout: 'The upload took too long. Try again or use a smaller export.',
		invalid_document:
			'The file could not be verified as a PDF or DOCX document. Try another export.',
		invalid_multipart: 'The upload could not be read. Choose a PDF or DOCX file again.'
	},

	profile: {
		title: 'Profile — Intro',
		eyebrow: 'Profile',
		importLead:
			'Bring a CV and/or LinkedIn — file, link, or paste. Use one source alone, or both so they complement each other; Intro merges instead of replacing.',
		reviewLead:
			'Review the structured fields. Import again anytime to merge more from CV or LinkedIn.',
		cvWord: 'CV',
		linkedInWord: 'LinkedIn',
		neededLabel: 'Needed for applications',
		neededBody: 'Import or confirm your profile, then continue to target the job.',
		panelsAria: 'Profile panels',
		importTab: 'Import',
		reviewTab: 'Review',
		assist: 'Use AI to clean up profile fields after import',
		assistOn:
			'AI can tidy fields like your headline and skills. Your work and education entries stay unchanged.',
		assistOff: 'Connect a ready AI provider under Connection to enable assist.',
		sourceA: 'Source A',
		cvHeading: 'Curriculum (CV)',
		cvLead:
			'PDF/DOCX export, or paste the CV text. Standalone is enough; pairing with LinkedIn fills gaps.',
		uploadCv: 'Upload PDF / DOCX',
		uploadCvHint: 'Recommended when you already trust the export.',
		chooseFile: 'Choose file',
		readingFile: 'Reading file…',
		structuring: 'Structuring…',
		pasteCv: 'Or paste CV text',
		fullCv: 'Full CV copy',
		cvPlaceholder: 'Paste CV text here…',
		addCvPaste: 'Add CV paste',
		importIssue: 'Import issue',
		sourceB: 'Source B',
		liHeading: 'LinkedIn / web',
		liLead:
			'Profile URL, a LinkedIn PDF export, or pasted text. Works alone, or merge after a CV import.',
		profileUrl: 'Profile URL',
		urlHint: 'LinkedIn or personal site — often blocked; keep a PDF handy as backup.',
		url: 'URL',
		urlPlaceholder: 'https://www.linkedin.com/in/…',
		addFromUrl: 'Add from URL',
		fetching: 'Fetching…',
		uploadLi: 'Upload LinkedIn PDF',
		uploadLiHint: 'Save to PDF on LinkedIn. That export has its own parser.',
		chooseLi: 'Choose LinkedIn PDF',
		pasteLi: 'Or paste LinkedIn text',
		about: 'About / experience copy',
		liPlaceholder: 'Paste LinkedIn profile text here…',
		addLiPaste: 'Add LinkedIn paste',
		demo: 'Demo only — load a fictional sample (not for real applications).',
		loadSample: 'Load John Doe sample',
		needsReview: 'Needs review',
		sourcesMerged: 'Sources merged',
		identity: 'Identity',
		fullName: 'Full name',
		email: 'Email',
		phone: 'Phone',
		headline: 'Headline',
		location: 'Location',
		summary: 'Summary',
		experience: (n: number) => `Experience (${n})`,
		titleField: 'Title',
		company: 'Company',
		start: 'Start',
		end: 'End',
		bullets: 'Bullets (one per line)',
		noExperience: 'No experience yet — import a CV or LinkedIn source.',
		education: (n: number) => `Education (${n})`,
		add: 'Add',
		degree: 'Degree',
		school: 'School',
		remove: 'Remove',
		noEducation: 'No education entries yet.',
		skillsHeading: 'Skills & languages',
		skills: 'Skills (comma-separated)',
		languages: 'Languages (comma-separated)',
		links: 'Links',
		urls: 'URLs (one per line)',
		certs: 'Certifications',
		onePerLine: 'One per line',
		save: 'Save profile',
		saveAndContinue: 'Save and continue',
		continueToJob: 'Continue to job',
		importMore: 'Import more',
		clear: 'Clear',
		profileSaved: 'Profile saved.',
		profileCleared: 'Profile cleared.',
		sampleLoaded:
			'Loaded John Doe sample profile for demos — replace with your own before a real application.',
		aiRefined: ' AI refined structure.',
		clearReason: 'Clearing the profile removes imported facts from this browser.',
		sampleReason: 'Loading the sample replaces your current profile in this browser.',
		ingestUnreachable: 'Could not reach the ingest endpoint.',
		uploadFailed: 'Upload failed.',
		pasteFailed: 'Paste ingest failed.',
		urlFailed: 'URL ingest failed.',
		urlBlocked:
			'Intro can only read permitted public web pages. Upload a PDF export or paste instead.',
		urlProxy:
			'Intro cannot verify arbitrary URLs through this network proxy. Upload a PDF export or paste instead.',
		urlTooLarge: 'The profile page is too large to import. Upload a PDF export or paste instead.',
		urlTimeout: 'The profile page took too long to load. Upload a PDF export or paste instead.',
		dateReview: {
			title: 'Review LinkedIn dates',
			description:
				'The PDF and your profile have different dates for the same role. Choose one date per field. Nothing from this import is saved until you apply it.',
			start: 'Start date',
			end: 'End date',
			keep: 'Keep profile date',
			use: 'Use LinkedIn date',
			apply: 'Apply import',
			discard: 'Discard import',
			stale: 'Your saved profile changed. Discard this import, reload the page, and try again.'
		},
		mergedLinkedInPdf: (had: boolean): string =>
			had
				? 'Merged the LinkedIn PDF export into your profile.'
				: 'Imported the LinkedIn PDF export. Add a CV next if it fills gaps.',
		mergedGeneralOnLinkedIn: (name: string, had: boolean) =>
			had
				? `Merged ${name} into your profile with the general parser.`
				: `Read ${name} with the general parser and saved it on the LinkedIn source.`,
		mergedCv: (name: string, had: boolean) =>
			had
				? `Merged facts from ${name} into your profile.`
				: `Imported from ${name}. Add LinkedIn next if it fills gaps — sources merge.`,
		mergedPaste: (label: string, had: boolean) =>
			had
				? `Merged ${label} into your profile.`
				: `Structured from ${label}. Review fields — you can still add the other source.`,
		cvPaste: 'CV paste',
		liPaste: 'LinkedIn paste',
		mergedUrl: (had: boolean): string =>
			had
				? 'Merged LinkedIn / URL into your profile.'
				: 'Imported from URL. Review fields — add a CV export if gaps remain.',
		urlBestEffort: 'URL import is best-effort — merged where possible. Double-check every field.'
	},
	templates: {
		title: 'Templates — Intro',
		eyebrow: 'Templates',
		heading: 'CV models',
		lead: 'Pick a curated model for most applications. Build a blank order or upload a CV only when you need a custom section map — clicks open a John Doe sample.',
		draftSaved: 'Draft saved',
		draftWaiting: 'Your job-target progress is waiting.',
		returnToApplication: 'Return to application',
		couldNotUpload: 'Couldn’t upload',
		clickSample: 'Click for sample',
		sample: 'Sample',
		sampleLead: 'John Doe fixture — structure only. Your profile facts fill the real CV.',
		default: 'Default',
		useDefault: 'Use as default',
		emptySections: '(empty)',
		density: (density: string, style: string) => `density ${density} · ${style} headings`,
		source: (name: string, org: string) => `Source: ${name} — ${org}.`,
		buildOwn: 'Build your own',
		buildOwnHint:
			'Blank section order or upload a CV to infer a model (structure only — not a layout clone).',
		blank: 'Blank',
		blankHint: 'Toggle sections to build an order, then save. Use as the application default.',
		blankSections: 'Blank CV sections',
		up: 'Up',
		down: 'Down',
		noSections: 'No sections yet — toggle above to build an order.',
		saveBlank: 'Save blank order',
		fromFile: 'From file',
		fromFileHint:
			'Upload a PDF or DOCX. Intro maps headings to a section order — inspiration only.',
		reading: 'Reading…',
		uploadFile: 'Upload PDF or DOCX',
		modelName: 'Model name',
		uploadedSections: 'Uploaded CV sections',
		saveUploaded: 'Save uploaded model',
		remove: 'Remove',
		defaultSet: (name: string) => `Default template set to ${name}.`,
		pickSection: 'Pick at least one section before saving.',
		blankSaved: 'Blank section order saved.',
		inferFailed: 'Could not infer a template from that file.',
		inferred: (n: number) => `Inferred ${n} sections from headings. Review and save.`,
		noHeadings: 'No clear headings found — started from a classic order. Edit and save.',
		inferUnreachable: 'Could not reach the template infer endpoint.',
		uploadFirst: 'Upload a CV first.',
		uploadedSaved: (name: string) => `Uploaded model saved as “${name}”.`,
		uploadedRemoved: 'Uploaded model removed.',
		sampleAria: (name: string) => `Sample CV — ${name}`,
		previewAria: (name: string) => `Preview sample CV for ${name}`,
		sections: sectionEn,
		previewSections: previewSectionEn
	},
	wizard: {
		title: 'New application — Intro',
		eyebrow: 'New application',
		heading: 'Target the job',
		lead: 'URL first; paste is the fallback when the board blocks fetch. Then optional company research — facts stay proposed until you approve them.',
		stepsAria: 'Steps',
		job: 'Job',
		company: 'Company',
		outputs: 'Outputs',
		details: 'Details',
		fitMap: 'Fit map',
		coverLetterLead: 'A one-page letter from your profile and this job.',
		cvLead: 'A CV tailored to the posting, using your history.',
		fitMapLead: 'A requirement map from your profile against this posting.',
		fitMapRequired: 'Review the role requirements before drafting a CV or cover letter.',
		comboNone: 'Choose what to make. Nothing is selected yet.',
		comboMap: 'Fit map only.',
		comboLetter: 'Cover letter from your profile and the job.',
		comboCv: 'A tailored CV from this posting.',
		comboBoth: 'Cover letter and CV.',
		stepN: (n: number) => `Step ${n}`,
		stepNofM: (n: number, m: number) => `Step ${n} of ${m}`,
		stepsChanged: (m: number) => `Now ${m} steps.`,
		stepsUnknown: 'Step count not set until you choose an output.',
		stepsPending: 'More steps after you choose',
		goToField: 'Go to field',
		goToProfile: 'Go to profile',
		basicDraft: 'Add a complete job description before starting a draft.',
		gateJobTitle: 'Add a job title for the cover letter.',
		gateReview: 'Proposed facts stay on the desk for you to approve.',
		gateJdFit: 'Fit map needs a job posting.',
		gateProfile: 'Import a profile first.',
		outputsGroup: 'What to make',
		jobTitleRequired: 'Required for a cover letter.',
		note: 'Note',
		fetchingJob: 'Fetching the job…',
		jobUrl: 'Job post URL',
		jobTitle: 'Job title',
		jobTitlePlaceholder: 'Role you are applying for',
		jobTitleHint: 'A fetched posting does not lock the job title.',
		jobPaste: 'Job description (paste fallback)',
		jobPastePlaceholder: 'Paste the full posting if the URL fails or as the primary source…',
		assistJob: 'Use AI to refine job extract',
		assistJobOn:
			'Assist is on for this wizard when checked — including company research next. Still starts from deterministic parse; LLM only keeps grounded claims.',
		assistOff: 'Needs a ready AI connection (not Manual). Opt-in stays off until you connect.',
		fetching: 'Fetching…',
		stopFetch: 'Stop fetch',
		researching: 'Researching the company…',
		companyTbd: 'Company TBD',
		companySite: 'Company website (optional)',
		notes: 'Your notes about the company (optional)',
		notesPlaceholder: 'Why this company, product one-liner, anything you already know…',
		assistFacts: 'Use AI to refine company facts',
		assistFactsOn:
			'Same assist setting as the job step. Heuristic facts first; LLM only adds grounded claims.',
		assistFactsOff: 'Needs a ready AI connection (not Manual).',
		skip: 'Skip research',
		researchingBtn: 'Researching…',
		gather: 'Gather facts',
		stopResearch: 'Stop research',
		proposed: (n: number) =>
			`${n} proposed fact${n === 1 ? '' : 's'} stay proposed until you approve or reject each claim. Create opens Fit review. Choose language, outputs, and models. Language applies to the whole application.`,
		appLang: 'Application language',
		appLangHint:
			'One language for company briefing, CV, and cover letter. Suggested from BR models when you have not chosen yet.',
		english: 'English',
		portuguese: 'Português',
		coverLetter: 'Cover letter',
		cv: 'CV',
		browseTemplates: 'Browse templates',
		create: 'Create application',
		jobNeedSource: 'Add a job URL or paste at least 40 characters of the posting.',
		jobFetchTimeout: 'The job page took too long to load.',
		jobFetchTooLarge: 'The job page is too large to import.',
		jobFetchMismatch: 'The page did not match the requested vacancy.',
		jobFetchBlocked: 'Intro can only read permitted public web pages.',
		jobFetchProxy: 'Intro cannot verify arbitrary URLs through this network proxy.',
		jobLocationConflict:
			'The board and job description list different locations. Check the location before applying.',
		jobFetchAmbiguous: 'The page contains conflicting vacancies. Open the individual job instead.',
		jobPasteInstead: 'Paste the job description instead.',
		jobRetryOrPaste: 'Try again or paste the job description.',
		outputsNeedOne: 'Choose at least one output.',
		createFailed: 'Could not create this application.',
		unfinished: 'This application draft is not finished.',
		jobImport: {
			url: 'Imported text from the job URL.',
			paste: 'Using the pasted job description.',
			paste_fallback: 'The URL could not be read. Using the pasted job description.',
			url_title:
				'Recovered the job title. Go back and paste the description for job-specific tailoring.'
		},
		jobAssistance: {
			llm: 'AI assisted with extracting the job details.',
			fallback: 'Used the built-in extractor after AI assistance was unavailable.',
			needs_description: 'AI assistance needs a job description.'
		},
		factsAssist: (n: number) =>
			`Company research used AI assist (${n} new proposed fact${n === 1 ? '' : 's'}).`,
		factsFallback:
			'AI assist unavailable or fell back — used deterministic company facts where possible.'
	},
	setup: {
		title: 'Configure AI — Intro',
		settings: 'AI settings',
		already: 'Already connected',
		alreadyLead:
			'Your connection settings are saved. You can return to the studio or change the connection.',
		current: 'Current',
		continueStudio: 'Continue to studio',
		change: 'Change connection',
		setupEyebrow: 'AI setup',
		connect: 'Connect your AI',
		connectLead:
			'Intro does not sell model access. Bring an API key, a local daemon, or a provider CLI — or continue in manual mode (deterministic generate only).',
		sessionKey: 'Session key needed',
		sessionKeyBody:
			'is still configured, but its key is unavailable in this session or the OS keychain. Enter the key again to use AI. Saved work remains available.',
		testing: 'Testing…',
		retest: 'Retest',
		runTest: 'Run test',
		testLead:
			'We send a tiny JSON ping through your provider. Confirm stays locked until the test passes.',
		connected: 'Connected',
		reached: (model: string, ms: number) => `Reached ${model} in ${ms}ms.`,
		couldNotConnect: 'Couldn’t connect',
		code: 'Code',
		providerResponse: 'Provider response',
		manualTitle: 'Manual comparison',
		manualConfirm:
			'Explicitly choose deterministic template comparison without AI. This is not AI tailoring. You can add a connection later.',
		manualSaved:
			'Manual mode saved. You can import and edit; generate uses a deterministic template (no LLM) until you add a connection. Revisit Connection anytime.',
		saveProvider: 'Save',
		andOpen: 'and open the studio.',
		enter: 'Enter studio',
		replaceManual:
			'Manual only turns off the LLM and replaces your current AI connection. Deterministic generate still works.',
		replaceConnection: 'Saving replaces your current AI connection settings.',
		back: 'Back',
		continue: 'Continue',
		apiKey: 'API key',
		baseUrl: 'Base URL (optional)',
		endpoint: 'Endpoint',
		binary: 'Binary path (optional)',
		model: 'Model',
		search: 'Search',
		order: 'Order'
	},
	desk: {
		application: 'Application',
		missing: 'Application',
		notFound: 'Application not found.',
		at: 'at',
		cv: 'CV',
		letterShort: 'Letter',
		approvedFacts: (n: number) => `${n} approved facts`,
		narrativeToReview: (n: number) => `${n} narrative to review`,
		stepsAria: 'Application steps',
		factsStep: '1. Facts',
		generateStep: '2. Generate',
		editStep: '3. Edit and export',
		language: 'Language',
		english: 'English',
		portuguese: 'Português',
		englishAria: 'English',
		portugueseAria: 'Português',
		languageGroup: 'Application language',
		languageHint: 'Applies to briefing, CV, letter, and rewrite.',
		factsEyebrow: '1 · Facts',
		companyFacts: 'Company facts',
		factsLead:
			'Review narrative claims before generate. Job fields are shown for context only. Generation uses approved narrative facts plus your profile.',
		jobSource: 'Job source',
		jobTitle: 'Job title',
		jobTitleHint: 'Type the role here. A fetched posting does not lock the job title.',
		noFacts: 'No facts yet. Drafts will use your profile and the job title.',
		jobFields: 'Job fields',
		jobFieldsHint: 'Extracted labels for context — not pasted into letter prose.',
		narrative: 'Company narrative',
		narrativeHint: 'Approve claims you trust for “why this company” and briefing.',
		aiProposed: 'AI proposed',
		extracted: 'extracted',
		factApproved: 'approved',
		factRejected: 'rejected',
		factProposed: 'proposed',
		noNarrative: 'No narrative company claims yet. Drafts will use your profile and the job title.',
		briefing: 'Company briefing',
		themes: 'Themes',
		generateEyebrow: '2 · Generate',
		buildDrafts: 'Build drafts',
		generateLead: (lang: string) => `Pick a model, then generate in ${lang}.`,
		dualRow: 'CV and letter share a row on a wide window after both drafts exist.',
		draftReady: 'Draft ready',
		notGenerated: 'Not generated',
		browseTemplates: 'Browse templates',
		generating: 'Generating…',
		regenerateCv: 'Regenerate CV',
		generateCv: 'Generate CV',
		coverLetter: 'Cover letter',
		regenerateLetter: 'Regenerate letter',
		generateLetter: 'Generate letter',
		generatingCv: 'Generating the CV…',
		generatingLetter: 'Generating the letter…',
		editEyebrow: '3 · Edit and export',
		refine: 'Refine and download',
		editReady: 'Edit the draft here. PDF and Print use the same page layout.',
		editEmpty: 'The draft will appear in this pane after you generate it.',
		cvDraft: 'CV draft',
		letterDraft: 'Letter draft',
		print: 'Print',
		cvLengthHint: 'This draft may exceed the two-page CV limit.',
		cvExportOverLimit: (pages: number) =>
			`This CV uses ${pages} pages. Export requires two or fewer.`,
		cvLengthAiSuggestion:
			'Select a long passage and use Shorten to review a suggestion, or edit lower-priority details yourself.',
		cvLengthManualSuggestion:
			'Shorten long bullets or remove repeated and less relevant details. Your draft is unchanged.',
		cvExportFailed: 'Intro couldn’t export this CV. Your draft is unchanged.',
		length: 'Length',
		loadingEditor: 'Loading editor…',
		cvWait: 'This stays here until the CV draft is ready.',
		cvEmptyTitle: 'The CV draft will appear here',
		cvEmptyBody: 'It shows up after you generate the CV above. This panel stays empty until then.',
		letterWait: 'This stays here until the letter draft is ready.',
		letterEmptyTitle: 'The letter draft will appear here',
		letterEmptyBody:
			'It shows up after you generate the letter above. This panel stays empty until then.',
		delete: 'Delete',
		note: 'Note',
		changeCv: 'Changing the CV model keeps the current draft until you regenerate.',
		changeLetter: 'Changing the letter model keeps the current draft until you regenerate.',
		changeLang:
			'Changing language clears the company briefing. Regenerate CV and letter drafts in the new language.',
		regenerateLetterReason: 'Regenerate replaces the current cover letter draft.',
		regenerateCvReason: 'Regenerate replaces the current CV draft.',
		deleteReason: 'Deleting this application removes its drafts and exports from this browser.',
		langSet: (code: string) =>
			`Language set to ${code}. Briefing will rebuild on next generate; regenerate drafts to rewrite in this language.`,
		letterModelUpdated:
			'Letter model updated. Regenerate the letter column to apply the new structure.',
		cvModelUpdated: 'CV model updated. Regenerate the CV column to apply the new structure.',
		rewriteLlm: (latency: string) => `Rewrite suggestion generated with AI assist${latency}.`,
		rewriteNoProvider: (latency: string) =>
			`Rewrite needs a ready AI connection (Manual keeps the original).${latency}`,
		rewriteUngrounded: (latency: string) =>
			`Rewrite failed grounding checks — kept your original text.${latency}`,
		rewriteIncomplete: (latency: string) =>
			`Rewrite returned too little text — kept your original.${latency}`,
		rewriteError: (latency: string) =>
			`Rewrite request failed — kept your original text.${latency}`,
		rewriteUnchanged: (latency: string) => `Selection unchanged.${latency}`,
		fallbackCvLlm: (name: string, latency: string) =>
			`CV tailored with your AI connection using ${name}${latency}.`,
		fallbackLetterLlm: (name: string, latency: string) =>
			`Letter tailored with ${name} (facts allowlisted)${latency}.`,
		fallbackCvNoProvider: (name: string, latency: string) =>
			`CV built from profile using ${name} (deterministic — no AI connection${latency}).`,
		fallbackLetterNoProvider: (name: string, latency: string) =>
			`Letter built with ${name} (deterministic — no AI connection${latency}).`,
		fallbackCvPageLimit: (name: string, latency: string) =>
			`The AI CV exceeded two pages. Kept the draft built from your profile (${name}${latency}).`,
		fallbackIncomplete: (kind: string, name: string, latency: string) =>
			`${kind} AI output was incomplete; used deterministic draft (${name}${latency}).`,
		fallbackUngrounded: (kind: string, name: string, latency: string) =>
			`${kind} AI output failed grounding checks; used deterministic draft (${name}${latency}).`,
		fallbackError: (kind: string, name: string, latency: string) =>
			`${kind} AI request failed; used deterministic draft (${name}${latency}).`,
		fallbackCvDeterministic: (name: string, latency: string) =>
			`CV built from profile using ${name} (deterministic${latency}).`,
		fallbackLetterDeterministic: (name: string, latency: string) =>
			`Letter built with ${name} (deterministic${latency}).`
	},
	pickers: {
		cvTemplates: 'CV templates',
		cvTemplate: 'CV template',
		letterModels: 'Cover letter models',
		letterModel: 'Cover letter model',
		rewrite: 'Rewrite selection',
		clickPreview: 'Click preview for a John Doe sample.',
		emptyOrder: 'Empty — build order in Templates',
		browseSources: 'for sources and blank builder.',
		paragraphs: 'paragraphs',
		headings: 'headings'
	}
};

const pt: typeof en = {
	updated: 'Atualizado',
	caution: 'Atenção',
	issue: 'Problema',
	dismiss: 'Fechar',
	back: 'Voltar',
	continue: 'Continuar',
	next: 'Próximo',
	cancel: 'Cancelar',
	close: 'Fechar',
	backToStudio: 'Voltar ao estúdio',
	leaveProgress: 'Continuar e deixar este progresso para trás?',
	errorSurface: {
		showDetails: 'Ver detalhes',
		hideDetails: 'Ocultar detalhes',
		copyDetails: 'Copiar detalhes',
		copied: 'Copiado',
		nextSteps: 'O que tentar',
		summaries: {
			unauthorized: 'O provedor recusou a chave.',
			model_not_found: 'Esse id de modelo não foi encontrado.',
			unreachable: 'Não foi possível alcançar o provedor.',
			external_blocked: 'O CLI precisa do aplicativo desktop.',
			timeout: 'O teste de conexão esgotou o tempo.',
			invalid_json: 'O modelo respondeu, mas não com o JSON do ping.',
			schema_invalid: 'A resposta não era JSON estrito.',
			rate_limited: 'O provedor limitou esta requisição.',
			unsupported: 'Este provedor não está disponível aqui.',
			cli_workspace_trust: 'O Cursor CLI pede confiança na pasta.',
			unknown: 'O teste de conexão não teve êxito.'
		},
		expectedLabel: 'Esperado:',
		expectedPing: '{"ok":true}',
		receivedLabel: 'Recebido:',
		steps: {
			unauthorized: [
				'Cole a chave de API de novo.',
				'Confirme que a chave está habilitada para este modelo.',
				'Teste de novo.'
			],
			model_not_found: [
				'Confira a grafia do id do modelo.',
				'Atualize a lista e escolha um modelo que exista.',
				'No Ollama, rode ollama pull antes.'
			],
			unreachable: [
				'Confira o endpoint ou o caminho do binário do CLI.',
				'Confirme que o daemon ou o CLI está em execução.',
				'Teste de novo.'
			],
			external_blocked: [
				'Use o aplicativo desktop — o CLI não roda numa aba comum do navegador.',
				'Ou mude para API, Local ou Manual.',
				'Ative allow-external se o prompt sair desta máquina.'
			],
			timeout: [
				'Teste de novo — a primeira execução pode ser lenta.',
				'Tente um modelo mais rápido.',
				'Confira a rede e tente outra vez.'
			],
			invalid_json: [
				'Teste de novo daqui a pouco.',
				'Tente outro modelo.',
				'Abra os detalhes da resposta bruta.'
			],
			schema_invalid: [
				'Teste de novo daqui a pouco.',
				'Tente outro modelo.',
				'Abra os detalhes da resposta bruta.'
			],
			rate_limited: [
				'Espere um momento e teste de novo.',
				'Confira a cota do provedor.',
				'Tente outro modelo se o limite continuar.'
			],
			unsupported: [
				'Escolha outro tipo de provedor.',
				'Confira se este CLI está instalado.',
				'Teste de novo.'
			],
			cli_workspace_trust: [
				'Atualize o CLI (ele aceita --trust).',
				'Ou rode-o no terminal e aceite o aviso de confiança.',
				'Teste de novo.'
			],
			unknown: [
				'Confira os ajustes da conexão.',
				'Abra os detalhes do erro bruto.',
				'Teste de novo.'
			]
		}
	},
	chrome: {
		studio: 'Estúdio',
		applications: 'Candidaturas',
		profile: 'Perfil',
		templates: 'Modelos',
		navAria: 'Estúdio',
		lang: 'Idioma',
		langAria: 'Idioma do estúdio',
		changeConnection: 'Alterar conexão',
		configureConnection: 'Configurar IA',
		reenterKey: 'Informar a chave',
		studioHome: 'Início do estúdio Intro',
		theme: (current, extra, next) => `Tema: ${current}${extra}. Clique para ${next}.`
	},
	theme: { system: 'Sistema', light: 'Claro', dark: 'Escuro' },
	home: {
		title: 'Estúdio — Intro',
		eyebrow: 'Estúdio',
		heading: 'Suas candidaturas',
		recent: 'Recentes',
		connection: (label, profile) => `Conexão: ${label}. Perfil: ${profile}.`,
		continueDraft: 'Continuar rascunho',
		newApplication: 'Nova candidatura',
		browseTemplates: 'Ver modelos',
		importFirst: 'Importe o perfil primeiro',
		empty:
			'Nenhuma candidatura ainda. Importe um perfil (ou carregue o exemplo John Doe), escolha um modelo e defina a vaga.',
		goToProfile: 'Ir para o perfil',
		approvedFacts: (n) => `${n} fatos aprovados`,
		noProfile: 'Nenhum perfil ainda',
		unnamed: 'Rascunho de perfil (sem nome)'
	},
	documentImport: {
		document_too_large: 'O documento é grande demais para importar. Use um arquivo de até 8 MiB.',
		document_transport_limit:
			'O arquivo excede o limite de envio desta instalação. Use uma versão menor.',
		document_page_limit: 'O PDF tem mais de 20 páginas. Importe uma versão mais curta.',
		document_content_limit:
			'O documento excede os limites de conteúdo. Use uma versão mais simples ou cole o texto.',
		document_upload_timeout: 'O envio demorou demais. Tente novamente ou use um arquivo menor.',
		invalid_document: 'Não foi possível verificar o arquivo como PDF ou DOCX. Tente outra versão.',
		invalid_multipart: 'Não foi possível ler o envio. Escolha novamente um arquivo PDF ou DOCX.'
	},

	profile: {
		title: 'Perfil — Intro',
		eyebrow: 'Perfil',
		importLead:
			'Traga um CV e/ou o LinkedIn — arquivo, link ou texto. Use uma fonte só, ou as duas para se completarem; o Intro mescla em vez de substituir.',
		reviewLead:
			'Revise os campos estruturados. Importe de novo quando quiser mesclar mais do CV ou do LinkedIn.',
		cvWord: 'CV',
		linkedInWord: 'LinkedIn',
		neededLabel: 'Necessário para candidaturas',
		neededBody: 'Importe ou confirme o perfil e siga para definir a vaga.',
		panelsAria: 'Painéis do perfil',
		importTab: 'Importar',
		reviewTab: 'Revisar',
		assist: 'Usar IA para ajustar dados do perfil depois da importação',
		assistOn:
			'A IA pode ajustar campos como seu título e suas habilidades. Seu histórico profissional e acadêmico não muda.',
		assistOff: 'Conecte um provedor de IA pronto em Conexão para habilitar o auxílio.',
		sourceA: 'Fonte A',
		cvHeading: 'Currículo (CV)',
		cvLead:
			'Exportação PDF/DOCX, ou cole o texto do CV. Sozinho já basta; junto com o LinkedIn preenche lacunas.',
		uploadCv: 'Enviar PDF / DOCX',
		uploadCvHint: 'Recomendado quando você já confia na exportação.',
		chooseFile: 'Escolher arquivo',
		readingFile: 'Lendo o arquivo…',
		structuring: 'Estruturando…',
		pasteCv: 'Ou cole o texto do CV',
		fullCv: 'Texto completo do CV',
		cvPlaceholder: 'Cole o texto do CV aqui…',
		addCvPaste: 'Adicionar CV colado',
		importIssue: 'Falha na importação',
		sourceB: 'Fonte B',
		liHeading: 'LinkedIn / web',
		liLead:
			'URL do perfil, um PDF exportado do LinkedIn, ou texto colado. Funciona sozinho, ou mescla depois de um CV.',
		profileUrl: 'URL do perfil',
		urlHint: 'LinkedIn ou site pessoal — muitas vezes bloqueado; tenha um PDF como reserva.',
		url: 'URL',
		urlPlaceholder: 'https://www.linkedin.com/in/…',
		addFromUrl: 'Adicionar pela URL',
		fetching: 'Buscando…',
		uploadLi: 'Enviar PDF do LinkedIn',
		uploadLiHint: 'Salvar como PDF no LinkedIn. Essa exportação tem o próprio parser.',
		chooseLi: 'Escolher PDF do LinkedIn',
		pasteLi: 'Ou cole o texto do LinkedIn',
		about: 'Texto de sobre / experiência',
		liPlaceholder: 'Cole o texto do perfil do LinkedIn aqui…',
		addLiPaste: 'Adicionar texto do LinkedIn',
		demo: 'Só para demonstração — carrega um exemplo fictício (não use em candidaturas reais).',
		loadSample: 'Carregar exemplo John Doe',
		needsReview: 'Precisa de revisão',
		sourcesMerged: 'Fontes mescladas',
		identity: 'Identidade',
		fullName: 'Nome completo',
		email: 'E-mail',
		phone: 'Telefone',
		headline: 'Título',
		location: 'Local',
		summary: 'Resumo',
		experience: (n) => `Experiência (${n})`,
		titleField: 'Cargo',
		company: 'Empresa',
		start: 'Início',
		end: 'Fim',
		bullets: 'Tópicos (um por linha)',
		noExperience: 'Nenhuma experiência ainda — importe um CV ou o LinkedIn.',
		education: (n) => `Formação (${n})`,
		add: 'Adicionar',
		degree: 'Curso',
		school: 'Instituição',
		remove: 'Remover',
		noEducation: 'Nenhuma formação ainda.',
		skillsHeading: 'Competências e idiomas',
		skills: 'Competências (separadas por vírgula)',
		languages: 'Idiomas (separados por vírgula)',
		links: 'Links',
		urls: 'URLs (uma por linha)',
		certs: 'Certificações',
		onePerLine: 'Uma por linha',
		save: 'Salvar perfil',
		saveAndContinue: 'Salvar e continuar',
		continueToJob: 'Continuar para a vaga',
		importMore: 'Importar mais',
		clear: 'Limpar',
		profileSaved: 'Perfil salvo.',
		profileCleared: 'Perfil apagado.',
		sampleLoaded:
			'Exemplo John Doe carregado para demonstração — substitua pelo seu antes de uma candidatura real.',
		aiRefined: ' A IA refinou a estrutura.',
		clearReason: 'Limpar o perfil remove os fatos importados neste navegador.',
		sampleReason: 'Carregar o exemplo substitui o perfil atual neste navegador.',
		ingestUnreachable: 'Não foi possível contactar o endpoint de importação.',
		uploadFailed: 'Falha no envio.',
		pasteFailed: 'Falha ao importar o texto colado.',
		urlFailed: 'Falha ao importar a URL.',
		urlBlocked: 'O Intro só pode ler páginas públicas permitidas. Importe um PDF ou cole o texto.',
		urlProxy:
			'O Intro não pode verificar URLs arbitrárias por meio deste proxy de rede. Importe um PDF ou cole o texto.',
		urlTooLarge:
			'A página do perfil é grande demais para importar. Importe um PDF ou cole o texto.',
		urlTimeout: 'A página do perfil demorou demais para carregar. Importe um PDF ou cole o texto.',
		dateReview: {
			title: 'Revise as datas do LinkedIn',
			description:
				'O PDF e o seu perfil têm datas diferentes para o mesmo cargo. Escolha uma data por campo. Nada desta importação será salvo até você aplicá-la.',
			start: 'Data de início',
			end: 'Data de término',
			keep: 'Manter data do perfil',
			use: 'Usar data do LinkedIn',
			apply: 'Aplicar importação',
			discard: 'Descartar importação',
			stale:
				'O perfil salvo mudou. Descarte esta importação, recarregue a página e tente novamente.'
		},
		mergedLinkedInPdf: (had) =>
			had
				? 'PDF do LinkedIn mesclado ao perfil.'
				: 'PDF do LinkedIn importado. Adicione um CV se ainda houver lacunas.',
		mergedGeneralOnLinkedIn: (name, had) =>
			had
				? `${name} mesclado ao perfil com o parser geral.`
				: `${name} lido com o parser geral e salvo na fonte do LinkedIn.`,
		mergedCv: (name, had) =>
			had
				? `Fatos de ${name} mesclados ao perfil.`
				: `Importado de ${name}. Adicione o LinkedIn se ainda houver lacunas — as fontes se mesclam.`,
		mergedPaste: (label, had) =>
			had
				? `${label} mesclado ao perfil.`
				: `Estruturado a partir de ${label}. Revise os campos — a outra fonte ainda pode ser adicionada.`,
		cvPaste: 'CV colado',
		liPaste: 'Texto do LinkedIn',
		mergedUrl: (had) =>
			had
				? 'LinkedIn / URL mesclado ao perfil.'
				: 'Importado da URL. Revise os campos — adicione um CV se ainda houver lacunas.',
		urlBestEffort:
			'A importação por URL é tentativa — mesclado onde foi possível. Confira cada campo.'
	},
	templates: {
		title: 'Modelos — Intro',
		eyebrow: 'Modelos',
		heading: 'Modelos de CV',
		lead: 'Escolha um modelo curado para a maioria das candidaturas. Monte uma ordem em branco ou envie um CV só quando precisar de um mapa de seções — o clique abre um exemplo John Doe.',
		draftSaved: 'Rascunho salvo',
		draftWaiting: 'O progresso da vaga está esperando.',
		returnToApplication: 'Voltar à candidatura',
		couldNotUpload: 'Não foi possível enviar',
		clickSample: 'Clique para o exemplo',
		sample: 'Exemplo',
		sampleLead: 'Fixture John Doe — só a estrutura. Os fatos do seu perfil preenchem o CV real.',
		default: 'Padrão',
		useDefault: 'Usar como padrão',
		emptySections: '(vazio)',
		density: (density, style) => `densidade ${density} · títulos ${style}`,
		source: (name, org) => `Fonte: ${name} — ${org}.`,
		buildOwn: 'Monte o seu',
		buildOwnHint:
			'Ordem de seções em branco, ou envie um CV para inferir um modelo (só a estrutura — não uma cópia do layout).',
		blank: 'Em branco',
		blankHint: 'Ative seções para montar a ordem e salve. Use como padrão da candidatura.',
		blankSections: 'Seções do CV em branco',
		up: 'Subir',
		down: 'Descer',
		noSections: 'Nenhuma seção ainda — ative acima para montar a ordem.',
		saveBlank: 'Salvar ordem em branco',
		fromFile: 'A partir de arquivo',
		fromFileHint:
			'Envie um PDF ou DOCX. O Intro mapeia os títulos para uma ordem de seções — só como inspiração.',
		reading: 'Lendo…',
		uploadFile: 'Enviar PDF ou DOCX',
		modelName: 'Nome do modelo',
		uploadedSections: 'Seções do CV enviado',
		saveUploaded: 'Salvar modelo enviado',
		remove: 'Remover',
		defaultSet: (name) => `Modelo padrão definido como ${name}.`,
		pickSection: 'Escolha ao menos uma seção antes de salvar.',
		blankSaved: 'Ordem de seções em branco salva.',
		inferFailed: 'Não foi possível inferir um modelo a partir desse arquivo.',
		inferred: (n) => `${n} seções inferidas a partir dos títulos. Revise e salve.`,
		noHeadings: 'Nenhum título claro — começamos por uma ordem clássica. Edite e salve.',
		inferUnreachable: 'Não foi possível contactar o endpoint de inferência.',
		uploadFirst: 'Envie um CV primeiro.',
		uploadedSaved: (name) => `Modelo enviado salvo como “${name}”.`,
		uploadedRemoved: 'Modelo enviado removido.',
		sampleAria: (name) => `CV de exemplo — ${name}`,
		previewAria: (name) => `Pré-visualizar CV de exemplo de ${name}`,
		sections: sectionPt,
		previewSections: sectionPt
	},
	wizard: {
		title: 'Nova candidatura — Intro',
		eyebrow: 'Nova candidatura',
		heading: 'Defina a vaga',
		lead: 'A URL vem primeiro; cole o texto quando o site bloquear a busca. Depois, a pesquisa da empresa é opcional — os fatos ficam propostos até você aprová-los.',
		stepsAria: 'Etapas',
		job: 'Vaga',
		company: 'Empresa',
		outputs: 'Entregas',
		details: 'Detalhes',
		fitMap: 'Mapa de aderência',
		coverLetterLead: 'Uma carta de uma página a partir do seu perfil e desta vaga.',
		cvLead: 'Um CV alinhado ao anúncio, com a sua trajetória.',
		fitMapLead: 'Um mapa de requisitos do seu perfil contra este anúncio.',
		fitMapRequired: 'Revise os requisitos da vaga antes de criar um CV ou uma carta.',
		comboNone: 'Escolha o que gerar. Nada está marcado ainda.',
		comboMap: 'Só o mapa de aderência.',
		comboLetter: 'Carta de apresentação a partir do perfil e da vaga.',
		comboCv: 'Um CV alinhado a este anúncio.',
		comboBoth: 'Carta e CV.',
		stepN: (n) => `Etapa ${n}`,
		stepNofM: (n, m) => `Etapa ${n} de ${m}`,
		stepsChanged: (m) => `Agora ${m} etapas.`,
		stepsUnknown: 'O número de etapas fica definido quando você escolhe uma entrega.',
		stepsPending: 'Mais etapas depois que você escolher',
		goToField: 'Ir ao campo',
		goToProfile: 'Ir ao perfil',
		basicDraft: 'Adicione a descrição completa da vaga antes de iniciar um rascunho.',
		gateJobTitle: 'Informe o título da vaga para a carta.',
		gateReview: 'Os fatos propostos ficam na mesa para você aprovar.',
		gateJdFit: 'O mapa de aderência precisa de um anúncio.',
		gateProfile: 'Importe um perfil primeiro.',
		outputsGroup: 'O que gerar',
		jobTitleRequired: 'Obrigatório para a carta.',
		note: 'Nota',
		fetchingJob: 'Buscando a vaga…',
		jobUrl: 'URL do anúncio',
		jobTitle: 'Título da vaga',
		jobTitlePlaceholder: 'Cargo pretendido',
		jobTitleHint: 'Um anúncio obtido não trava o título da vaga.',
		jobPaste: 'Descrição da vaga (cole se a URL falhar)',
		jobPastePlaceholder: 'Cole o anúncio completo se a URL falhar, ou use como fonte principal…',
		assistJob: 'Usar IA para refinar a extração da vaga',
		assistJobOn:
			'O auxílio fica ligado neste assistente quando marcado — inclusive na pesquisa da empresa. Ainda começa pelo parser determinístico; o modelo só mantém afirmações fundamentadas.',
		assistOff:
			'Precisa de uma conexão de IA pronta (não Manual). A opção fica desligada até você conectar.',
		fetching: 'Buscando…',
		stopFetch: 'Parar a busca',
		researching: 'Pesquisando a empresa…',
		companyTbd: 'Empresa a definir',
		companySite: 'Site da empresa (opcional)',
		notes: 'Suas notas sobre a empresa (opcional)',
		notesPlaceholder: 'Por que esta empresa, o produto em uma frase, o que você já sabe…',
		assistFacts: 'Usar IA para refinar os fatos da empresa',
		assistFactsOn:
			'A mesma opção de auxílio da etapa da vaga. Fatos heurísticos primeiro; o modelo só acrescenta afirmações fundamentadas.',
		assistFactsOff: 'Precisa de uma conexão de IA pronta (não Manual).',
		skip: 'Pular a pesquisa',
		researchingBtn: 'Pesquisando…',
		gather: 'Reunir fatos',
		stopResearch: 'Parar a pesquisa',
		proposed: (n) =>
			`${n} fato${n === 1 ? '' : 's'} proposto${n === 1 ? '' : 's'} permanece${n === 1 ? '' : 'm'} proposto${n === 1 ? '' : 's'} até você aprovar ou rejeitar cada afirmação. Criar abre a revisão de aderência. Escolha idioma, entregas e modelos. O idioma vale para a candidatura inteira.`,
		appLang: 'Idioma da candidatura',
		appLangHint:
			'Um idioma para o briefing da empresa, o CV e a carta. Sugerido a partir de modelos BR quando você ainda não escolheu.',
		english: 'English',
		portuguese: 'Português',
		coverLetter: 'Carta de apresentação',
		cv: 'CV',
		browseTemplates: 'Ver modelos',
		create: 'Criar candidatura',
		jobNeedSource: 'Informe a URL da vaga ou cole pelo menos 40 caracteres do anúncio.',
		jobFetchTimeout: 'A página da vaga demorou demais para carregar.',
		jobFetchTooLarge: 'A página da vaga é grande demais para importar.',
		jobFetchMismatch: 'A página não corresponde à vaga solicitada.',
		jobFetchBlocked: 'O Intro só pode ler páginas públicas permitidas.',
		jobFetchProxy: 'O Intro não pode verificar URLs arbitrárias por meio deste proxy de rede.',
		jobLocationConflict:
			'O portal e a descrição da vaga informam locais diferentes. Confira o local antes de se candidatar.',
		jobFetchAmbiguous: 'A página contém vagas conflitantes. Abra a vaga individual.',
		jobPasteInstead: 'Cole a descrição da vaga.',
		jobRetryOrPaste: 'Tente novamente ou cole a descrição da vaga.',
		outputsNeedOne: 'Escolha pelo menos uma entrega.',
		createFailed: 'Não foi possível criar esta candidatura.',
		unfinished: 'O rascunho desta candidatura não está concluído.',
		jobImport: {
			url: 'Importamos o texto da URL da vaga.',
			paste: 'Usamos a descrição da vaga que você colou.',
			paste_fallback: 'Não foi possível ler a URL. Usamos a descrição que você colou.',
			url_title:
				'Recuperamos o título da vaga. Volte e cole a descrição para personalizar a candidatura.'
		},
		jobAssistance: {
			llm: 'A IA ajudou a extrair os detalhes da vaga.',
			fallback: 'Usamos o extrator integrado porque o auxílio de IA estava indisponível.',
			needs_description: 'O auxílio de IA precisa de uma descrição da vaga.'
		},
		factsAssist: (n) =>
			`A pesquisa da empresa usou auxílio de IA (${n} fato${n === 1 ? '' : 's'} proposto${n === 1 ? '' : 's'} novo${n === 1 ? '' : 's'}).`,
		factsFallback:
			'Auxílio de IA indisponível ou em recuo — usamos fatos determinísticos da empresa quando foi possível.'
	},
	setup: {
		title: 'Configurar IA — Intro',
		settings: 'Ajustes de IA',
		already: 'Já conectado',
		alreadyLead:
			'Os ajustes da conexão estão salvos. Você pode voltar ao estúdio ou alterar a conexão.',
		current: 'Atual',
		continueStudio: 'Continuar para o estúdio',
		change: 'Alterar conexão',
		setupEyebrow: 'Configuração de IA',
		connect: 'Conecte sua IA',
		connectLead:
			'O Intro não vende acesso a modelos. Traga uma chave de API, um daemon local ou um CLI de provedor — ou continue no modo manual (geração só determinística).',
		sessionKey: 'Chave da sessão necessária',
		sessionKeyBody:
			'continua configurado, mas a chave não está disponível nesta sessão ou no cofre de chaves do sistema. Informe a chave novamente para usar a IA. O trabalho salvo continua disponível.',
		testing: 'Testando…',
		retest: 'Testar de novo',
		runTest: 'Executar teste',
		testLead:
			'Enviamos um ping JSON mínimo pelo seu provedor. Confirmar fica bloqueado até o teste passar.',
		connected: 'Conectado',
		reached: (model, ms) => `${model} respondeu em ${ms}ms.`,
		couldNotConnect: 'Não foi possível conectar',
		code: 'Código',
		providerResponse: 'Resposta do provedor',
		manualTitle: 'Comparação manual',
		manualConfirm:
			'Escolha explicitamente a comparação com modelos determinísticos, sem IA. Isso não é adaptação pela IA. Você pode adicionar uma conexão depois.',
		manualSaved:
			'Modo manual salvo. Você pode importar e editar; a geração usa um modelo determinístico (sem LLM) até você adicionar uma conexão. Volte em Conexão quando quiser.',
		saveProvider: 'Salvar',
		andOpen: 'e abrir o estúdio.',
		enter: 'Entrar no estúdio',
		replaceManual:
			'O modo manual desliga o LLM e substitui a conexão de IA atual. A geração determinística continua funcionando.',
		replaceConnection: 'Salvar substitui os ajustes atuais da conexão de IA.',
		back: 'Voltar',
		continue: 'Continuar',
		apiKey: 'Chave de API',
		baseUrl: 'URL base (opcional)',
		endpoint: 'Endpoint',
		binary: 'Caminho do binário (opcional)',
		model: 'Modelo',
		search: 'Busca',
		order: 'Ordem'
	},
	desk: {
		application: 'Candidatura',
		missing: 'Candidatura',
		notFound: 'Candidatura não encontrada.',
		at: 'em',
		cv: 'CV',
		letterShort: 'Carta',
		approvedFacts: (n) => `${n} fatos aprovados`,
		narrativeToReview: (n) => `${n} narrativas para revisar`,
		stepsAria: 'Etapas da candidatura',
		factsStep: '1. Fatos',
		generateStep: '2. Gerar',
		editStep: '3. Editar e exportar',
		language: 'Idioma',
		english: 'English',
		portuguese: 'Português',
		englishAria: 'English',
		portugueseAria: 'Português',
		languageGroup: 'Idioma da candidatura',
		languageHint: 'Vale para o briefing, o CV, a carta e a reescrita.',
		factsEyebrow: '1 · Fatos',
		companyFacts: 'Fatos da empresa',
		factsLead:
			'Revise as afirmações narrativas antes de gerar. Os campos da vaga aparecem só como contexto. A geração usa os fatos narrativos aprovados e o seu perfil.',
		jobSource: 'Fonte da vaga',
		jobTitle: 'Título da vaga',
		jobTitleHint: 'Digite o cargo aqui. Um anúncio obtido não trava o título da vaga.',
		noFacts: 'Nenhum fato ainda. Os rascunhos usarão o seu perfil e o título da vaga.',
		jobFields: 'Campos da vaga',
		jobFieldsHint: 'Rótulos extraídos para contexto — não entram na prosa da carta.',
		narrative: 'Narrativa da empresa',
		narrativeHint:
			'Aprove as afirmações em que você confia para o “por que esta empresa” e o briefing.',
		aiProposed: 'proposto pela IA',
		extracted: 'extraído',
		factApproved: 'aprovado',
		factRejected: 'rejeitado',
		factProposed: 'proposto',
		noNarrative:
			'Nenhuma afirmação narrativa da empresa ainda. Os rascunhos usarão o seu perfil e o título da vaga.',
		briefing: 'Briefing da empresa',
		themes: 'Temas',
		generateEyebrow: '2 · Gerar',
		buildDrafts: 'Montar rascunhos',
		generateLead: (lang) => `Escolha um modelo e gere em ${lang}.`,
		dualRow: 'CV e carta dividem a linha numa janela larga depois que os dois rascunhos existem.',
		draftReady: 'Rascunho pronto',
		notGenerated: 'Não gerado',
		browseTemplates: 'Ver modelos',
		generating: 'Gerando…',
		regenerateCv: 'Gerar CV de novo',
		generateCv: 'Gerar CV',
		coverLetter: 'Carta de apresentação',
		regenerateLetter: 'Gerar carta de novo',
		generateLetter: 'Gerar carta',
		generatingCv: 'Gerando o CV…',
		generatingLetter: 'Gerando a carta…',
		editEyebrow: '3 · Editar e exportar',
		refine: 'Refinar e baixar',
		editReady: 'Edite o rascunho aqui. PDF e Imprimir usam o mesmo layout de página.',
		editEmpty: 'O rascunho aparece neste painel depois que você gerar.',
		cvDraft: 'Rascunho do CV',
		letterDraft: 'Rascunho da carta',
		print: 'Imprimir',
		cvLengthHint: 'Este rascunho pode ultrapassar o limite de duas páginas.',
		cvExportOverLimit: (pages: number) =>
			`Este currículo tem ${pages} páginas. Para exportar, o máximo é duas.`,
		cvLengthAiSuggestion:
			'Selecione um trecho longo e use Encurtar para revisar uma sugestão ou ajuste os detalhes menos relevantes.',
		cvLengthManualSuggestion:
			'Encurte os tópicos longos ou remova detalhes repetidos e menos relevantes. Seu rascunho não foi alterado.',
		cvExportFailed: 'Não foi possível exportar o currículo. Seu rascunho não foi alterado.',
		length: 'Extensão',
		loadingEditor: 'Carregando o editor…',
		cvWait: 'Isto fica aqui até o rascunho do CV ficar pronto.',
		cvEmptyTitle: 'O rascunho do CV aparece aqui',
		cvEmptyBody: 'Ele surge depois que você gera o CV acima. Este painel fica vazio até lá.',
		letterWait: 'Isto fica aqui até o rascunho da carta ficar pronto.',
		letterEmptyTitle: 'O rascunho da carta aparece aqui',
		letterEmptyBody: 'Ele surge depois que você gera a carta acima. Este painel fica vazio até lá.',
		delete: 'Excluir',
		note: 'Nota',
		changeCv: 'Trocar o modelo de CV mantém o rascunho atual até você gerar de novo.',
		changeLetter: 'Trocar o modelo de carta mantém o rascunho atual até você gerar de novo.',
		changeLang:
			'Trocar o idioma apaga o briefing da empresa. Gere de novo o CV e a carta no novo idioma.',
		regenerateLetterReason: 'Gerar de novo substitui o rascunho atual da carta.',
		regenerateCvReason: 'Gerar de novo substitui o rascunho atual do CV.',
		deleteReason: 'Excluir esta candidatura remove os rascunhos e as exportações deste navegador.',
		langSet: (code) =>
			`Idioma definido como ${code}. O briefing será refeito na próxima geração; gere os rascunhos de novo para reescrever neste idioma.`,
		letterModelUpdated:
			'Modelo de carta atualizado. Gere de novo a coluna da carta para aplicar a nova estrutura.',
		cvModelUpdated:
			'Modelo de CV atualizado. Gere de novo a coluna do CV para aplicar a nova estrutura.',
		rewriteLlm: (latency) => `Sugestão de reescrita gerada com auxílio de IA${latency}.`,
		rewriteNoProvider: (latency) =>
			`A reescrita precisa de uma conexão de IA pronta (o modo Manual mantém o original).${latency}`,
		rewriteUngrounded: (latency) =>
			`A reescrita não passou na verificação de fundamento — mantivemos o texto original.${latency}`,
		rewriteIncomplete: (latency) =>
			`A reescrita devolveu pouco texto — mantivemos o original.${latency}`,
		rewriteError: (latency) => `A reescrita falhou — mantivemos o texto original.${latency}`,
		rewriteUnchanged: (latency) => `Seleção inalterada.${latency}`,
		fallbackCvLlm: (name, latency) =>
			`CV adaptado com a sua conexão de IA usando ${name}${latency}.`,
		fallbackLetterLlm: (name, latency) =>
			`Carta adaptada com ${name} (fatos na lista permitida)${latency}.`,
		fallbackCvNoProvider: (name, latency) =>
			`CV montado a partir do perfil com ${name} (determinístico — sem conexão de IA${latency}).`,
		fallbackLetterNoProvider: (name, latency) =>
			`Carta montada com ${name} (determinístico — sem conexão de IA${latency}).`,
		fallbackCvPageLimit: (name, latency) =>
			`O CV da IA passou de duas páginas. Mantivemos o rascunho feito a partir do seu perfil (${name}${latency}).`,
		fallbackIncomplete: (kind, name, latency) =>
			`A saída de IA do ${kind} ficou incompleta; usamos o rascunho determinístico (${name}${latency}).`,
		fallbackUngrounded: (kind, name, latency) =>
			`A saída de IA do ${kind} não passou na verificação de fundamento; usamos o rascunho determinístico (${name}${latency}).`,
		fallbackError: (kind, name, latency) =>
			`O pedido de IA do ${kind} falhou; usamos o rascunho determinístico (${name}${latency}).`,
		fallbackCvDeterministic: (name, latency) =>
			`CV montado a partir do perfil com ${name} (determinístico${latency}).`,
		fallbackLetterDeterministic: (name, latency) =>
			`Carta montada com ${name} (determinístico${latency}).`
	},
	pickers: {
		cvTemplates: 'Modelos de CV',
		cvTemplate: 'Modelo de CV',
		letterModels: 'Modelos de carta',
		letterModel: 'Modelo de carta',
		rewrite: 'Reescrever a seleção',
		clickPreview: 'Clique na prévia para um exemplo John Doe.',
		emptyOrder: 'Vazio — monte a ordem em Modelos',
		browseSources: 'para fontes e o construtor em branco.',
		paragraphs: 'parágrafos',
		headings: 'títulos'
	}
};

export type StudioCopy = typeof en;

export function studioCopy(lang: ApplicationLang): StudioCopy {
	return lang === 'pt' ? pt : en;
}
