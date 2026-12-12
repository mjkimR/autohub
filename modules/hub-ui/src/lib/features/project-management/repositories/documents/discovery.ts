import type { RepositoryDataSource } from '../data-source';
import type { RepoItem } from '../types';
import {
	parseRepositoryDocument,
	safePath,
	type DocumentListing,
	type DocumentSection,
	type RepositoryDocument
} from './model';

// devkit 0.2.0 archives at the docs root. Older branches keep archives inside roadmap.
const isMilestoneDirectory = (path: string) =>
	/^docs\/(?:packages\/[^/]+\/)?(?:roadmap(?:\/_archive)?|_archive\/roadmap)$/.test(path);
export const isMilestonePath = (path: string) =>
	safePath(path) &&
	/\/MS-[^/]+\.md$/.test(path) &&
	isMilestoneDirectory(path.slice(0, path.lastIndexOf('/')));
export const isProposalPath = (path: string) =>
	/^docs\/proposals\/PROP-[^/]+\/proposal\.md$/.test(path);
/** A spec unit's anchor document, `specs/<YYYY-MM>/<unit>/spec.md`. */
export const isSpecAnchorPath = (path: string) =>
	/^specs\/\d{4}-\d{2}\/[A-Za-z0-9_-]+\/spec\.md$/.test(path);
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function listChildren(
	source: RepositoryDataSource,
	path: string,
	ref: string,
	signal: AbortSignal
): Promise<RepoItem[]> {
	const result = await source.tree(path, ref, signal);
	const prefix = path ? `${path}/` : '';
	return (result.items ?? []).filter(
		(item) =>
			safePath(item.path) &&
			item.path.startsWith(prefix) &&
			!item.path.slice(prefix.length).includes('/')
	);
}

/** At most six repository requests run at once; optional roots come from successful parent listings. */
export async function discoverDocuments(
	source: RepositoryDataSource,
	ref: string,
	section: DocumentSection,
	signal: AbortSignal,
	includeProposalFiles = false,
	onprogress?: (listing: DocumentListing) => void
): Promise<DocumentListing> {
	const documents: RepositoryDocument[] = [],
		errors: string[] = [];
	const roots = await listChildren(source, '', ref, signal);
	const jobs: { path: string; file: boolean }[] = roots
		.filter(
			(item) =>
				item.type === 'dir' &&
				(section === 'roadmap'
					? item.path === 'docs' || item.path === 'specs'
					: item.path === (section === 'specs' ? 'specs' : 'docs'))
		)
		.map((item) => ({ path: item.path, file: false }));
	const seen = new Set<string>();
	const descend = (path: string) => {
		if (section === 'proposals')
			return path === 'docs/proposals' || /^docs\/proposals\/PROP-[^/]+$/.test(path);
		// Progress reads only each spec unit's anchor, never the unit's other records; the
		// milestones view reads milestones and proposal anchors only.
		if (section === 'roadmap' || section === 'milestones')
			return (
				(section === 'roadmap' && /^specs(?:\/\d{4}-\d{2}(?:\/[A-Za-z0-9_-]+)?)?$/.test(path)) ||
				/^docs\/proposals(?:\/PROP-[^/]+)?$/.test(path) ||
				/^docs\/packages(?:\/[^/]+)?$/.test(path) ||
				/^docs\/(?:packages\/[^/]+\/)?_archive$/.test(path) ||
				isMilestoneDirectory(path)
			);
		return section === 'specs' || includeProposalFiles || !path.startsWith('docs/proposals');
	};
	const include = (path: string) =>
		section === 'proposals'
			? isProposalPath(path)
			: section === 'roadmap' || section === 'milestones'
				? isMilestonePath(path) ||
					isProposalPath(path) ||
					(section === 'roadmap' && isSpecAnchorPath(path))
				: path.endsWith('.md');
	while (jobs.length && !signal.aborted) {
		const batch = jobs.splice(0, 6).filter((job) => {
			if (seen.has(job.path)) return false;
			seen.add(job.path);
			return true;
		});
		await Promise.all(
			batch.map(async (job) => {
				try {
					if (job.file)
						documents.push(parseRepositoryDocument(await source.blob(job.path, ref, signal)));
					else
						for (const item of await listChildren(source, job.path, ref, signal)) {
							if (item.type === 'dir' && descend(item.path))
								jobs.push({ path: item.path, file: false });
							else if (item.type === 'file' && include(item.path))
								jobs.push({ path: item.path, file: true });
						}
				} catch (error) {
					if (!signal.aborted) errors.push(`${job.path}: ${message(error)}`);
				}
			})
		);
		if (!signal.aborted)
			onprogress?.({
				documents: [...documents].sort((a, b) => a.path.localeCompare(b.path)),
				errors: [...errors]
			});
	}
	return { documents: documents.sort((a, b) => a.path.localeCompare(b.path)), errors };
}

export function milestoneRows(documents: RepositoryDocument[]) {
	const milestones = documents.filter((doc) => isMilestonePath(doc.path));
	const statuses = new Map(milestones.map((doc) => [doc.id, doc.status]));
	return milestones.map((document) => {
		const dependencies = Array.isArray(document.meta.depends_on)
			? document.meta.depends_on.filter((id): id is string => typeof id === 'string')
			: [];
		return {
			document,
			dependencies: dependencies.map((id) => ({ id, status: statuses.get(id) || 'unknown' })),
			members: documents.filter(
				(doc) =>
					isProposalPath(doc.path) &&
					doc.meta.milestone === document.id &&
					doc.status !== 'rejected'
			)
		};
	});
}
