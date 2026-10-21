import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import type { ApplicationJobSpec, JobTarget } from '$lib/domain/application';
import {
	ApplicationJobSpecInputSchema,
	JobTargetSchema,
	emptyJobTarget
} from '$lib/domain/application';
import { resolveProvider } from '$lib/ai/registry';
import { extractJobSpec } from '$lib/job/extract-job-spec';
import * as v from 'valibot';

export const POST: RequestHandler = async ({ request }) => {
	let body: {
		job?: JobTarget;
		text?: string;
		jobSpec?: ApplicationJobSpec | null;
		rederive?: boolean;
		assist?: boolean;
		connection?: AiConnection | null;
	};
	try {
		body = (await request.json()) as typeof body;
	} catch {
		return Response.json(
			{ ok: false, code: 'invalid_json', message: 'Body must be JSON.', errorCode: 'invalid_json' },
			{ status: 400 }
		);
	}

	let job: JobTarget | null = null;
	if (body.job) {
		const parsed = v.safeParse(JobTargetSchema, body.job);
		if (!parsed.success) {
			return Response.json(
				{
					ok: false,
					code: 'invalid_job',
					message: 'job must be a JobTarget.'
				},
				{ status: 400 }
			);
		}
		job = parsed.output;
	} else if (body.text?.trim()) {
		job = emptyJobTarget({ source: 'paste', rawText: body.text.trim() });
	}

	if (!job) {
		return Response.json(
			{
				ok: false,
				code: 'missing_context',
				message: 'A job posting (job or text) is required to extract a JobSpec.'
			},
			{ status: 400 }
		);
	}

	let stored: ApplicationJobSpec | null | undefined = undefined;
	if (body.jobSpec != null) {
		const parsed = v.safeParse(ApplicationJobSpecInputSchema, body.jobSpec);
		if (!parsed.success) {
			return Response.json(
				{
					ok: false,
					code: 'invalid_job_spec',
					message: 'jobSpec must match ApplicationJobSpecSchema.'
				},
				{ status: 400 }
			);
		}
		stored = parsed.output;
	}

	const connection = body.connection ?? null;
	const assist = body.assist !== false;
	const provider =
		assist && connection && connection.status === 'ready' ? resolveProvider(connection) : null;

	const started = Date.now();
	const result = await extractJobSpec(
		{
			job,
			stored,
			rederive: body.rederive === true,
			signal: request.signal
		},
		provider
	);

	return Response.json({
		ok: true,
		jobSpec: result.jobSpec,
		stale: result.stale,
		role: result.role,
		company: result.company,
		language: result.language,
		via: result.via,
		fallbackReason: result.fallbackReason,
		latencyMs: Date.now() - started,
		errorCode: result.errorCode,
		trace: result.trace,
		status: result.status,
		stages: result.stages
	});
};
