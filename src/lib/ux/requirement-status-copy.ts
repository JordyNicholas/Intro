export type RequirementStatus = 'covered' | 'partial' | 'gap';

export type RequirementStatusCopy = {
	listHeading: string;
	quoteLabel: string;
	status: Record<RequirementStatus, string>;
};

const EN: RequirementStatusCopy = {
	listHeading: 'Requirements',
	quoteLabel: 'From the record',
	status: {
		covered: 'Covered',
		partial: 'Partial',
		gap: 'Gap'
	}
};

const PT: RequirementStatusCopy = {
	listHeading: 'Requisitos',
	quoteLabel: 'No histórico',
	status: {
		covered: 'Coberto',
		partial: 'Parcial',
		gap: 'Em falta'
	}
};

export function requirementStatusCopy(lang: 'en' | 'pt'): RequirementStatusCopy {
	return lang === 'pt' ? PT : EN;
}
