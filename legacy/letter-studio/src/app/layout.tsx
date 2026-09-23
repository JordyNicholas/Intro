import type { Metadata } from 'next';
import { Newsreader, Outfit } from 'next/font/google';
import './globals.css';

const outfit = Outfit({
	subsets: ['latin'],
	variable: '--font-outfit'
});

const newsreader = Newsreader({
	subsets: ['latin'],
	style: ['normal', 'italic'],
	weight: ['400', '500', '600'],
	variable: '--font-newsreader'
});

export const metadata: Metadata = {
	title: 'Intro legacy letter studio',
	description:
		'A bilingual sample cover letter desk — tailor fictional demo copy, then print or copy.'
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
	return (
		<html lang="en" className={`${outfit.variable} ${newsreader.variable} h-full antialiased`}>
			<body className="min-h-full">{children}</body>
		</html>
	);
}
