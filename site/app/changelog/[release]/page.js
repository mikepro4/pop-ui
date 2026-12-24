import { ReleasePage } from '../../../src/changelog-page.ts';
import { made } from '../../made.js';
import { read } from '../../read.js';
import '../../../src/changelog.css';

export const dynamicParams = false;
export const generateStaticParams = () => made().releases.map((one) => ({ release: one.slug }));

const find = async (params) => {
  const { release } = await params;
  return made().releases.find((one) => one.slug === release);
};

export async function generateMetadata({ params }) {
  const { name } = await find(params);
  return { title: `${name} · Changelog · POP UI`, description: `What has changed in POP UI: ${name}.` };
}

export default async function Release({ params }) {
  const release = await find(params);
  return read(`changelog/${release.slug}`, ReleasePage, { release, pages: made().byName });
}
