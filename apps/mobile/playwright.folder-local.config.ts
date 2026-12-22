import config from './playwright.config';

export default {
  ...config,
  projects: config.projects?.map((project) => ({
    ...project,
    use: { ...project.use, channel: 'chrome' },
  })),
};
