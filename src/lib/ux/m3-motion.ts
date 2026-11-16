/** M3 motion tokens (easing + duration). CSS copies live in `src/app.css`. */

export const M3_MOTION_DURATION_MS = {
	short1: 50,
	short2: 100,
	short3: 150,
	short4: 200,
	medium1: 250,
	medium2: 300,
	medium3: 350,
	medium4: 400,
	long1: 450,
	long2: 500,
	long3: 550,
	long4: 600
} as const;

export const M3_MOTION_EASING = {
	standard: [0.2, 0, 0, 1],
	emphasized: [0.2, 0, 0, 1],
	emphasizedDecelerate: [0.05, 0.7, 0.1, 1],
	emphasizedAccelerate: [0.3, 0, 0.8, 0.15]
} as const;

export const M3_MOTION_TOKEN_NAMES = [
	'--md-sys-motion-easing-standard',
	'--md-sys-motion-easing-emphasized',
	'--md-sys-motion-easing-emphasized-decelerate',
	'--md-sys-motion-easing-emphasized-accelerate',
	'--md-sys-motion-duration-short1',
	'--md-sys-motion-duration-short2',
	'--md-sys-motion-duration-short3',
	'--md-sys-motion-duration-short4',
	'--md-sys-motion-duration-medium1',
	'--md-sys-motion-duration-medium2',
	'--md-sys-motion-duration-medium3',
	'--md-sys-motion-duration-medium4',
	'--md-sys-motion-duration-long1',
	'--md-sys-motion-duration-long2',
	'--md-sys-motion-duration-long3',
	'--md-sys-motion-duration-long4'
] as const;
