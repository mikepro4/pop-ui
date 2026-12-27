import { createElement as h, Fragment } from 'react';
import { InYourProject, UseWithAgent } from '../../../src/agents-page.ts';
import { PartPage } from '../../../src/part-page.ts';
import { firstSentence } from '../../../src/sections.ts';
import { LiveStage } from '../../live-stage.js';
import { made } from '../../made.js';
import { read } from '../../read.js';

export const dynamicParams = false;
export const generateStaticParams = () => made().pages.map((one) => ({ part: one.slug }));

const find = async (params) => {
  const { part } = await params;
  return made().pages.find((one) => one.slug === part);
};

export async function generateMetadata({ params }) {
  const page = await find(params);
  return { title: `${page.name} · POP UI`, description: firstSentence(page.purpose) };
}

export default async function Part({ params }) {
  const page = await find(params);
  const stage = made().stages[page.slug];
  return read(`components/${page.slug}`, PartPage, { page, take: h(Fragment, null, h(UseWithAgent, { part: { name: page.name, slug: page.slug } }), h(InYourProject, { slug: page.slug, install: made().install, live: Boolean(stage) })), stage: stage && h(LiveStage, { slug: page.slug, name: page.name, ...stage }) });
}
