import { db } from './database';
import { emailLogs } from '../api/src/db/schema';
import { createElement } from 'react';
import { AdminTestEmail } from '../api/src/modules/mail/templates/admin-test';
export const PREVIEW_KEY = /^[a-z0-9-]+$/;
export class MailService {
  provider = 'outbox';
  from = 'Zemi <preview@example.org>';
  templates = new Map();
  constructor() {
    this.registerPreview({
      template: 'admin-test',
      subject: 'Test email',
      render: () => createElement(AdminTestEmail, {}),
    });
  }
  registerPreview(p) {
    this.templates.set(p.template, p);
  }
  listPreviews() {
    return Array.from(this.templates.values()).map(({ template, subject, description }) => ({
      template,
      subject,
      description,
    }));
  }
  async renderPreview(template) {
    const p = this.templates.get(template);
    if (!p) return null;
    const { renderToStaticMarkup } = await import('react-dom/server.browser');
    const html = renderToStaticMarkup(await p.render());
    return {
      template,
      subject: p.subject,
      html,
      text: new DOMParser().parseFromString(html, 'text/html').body.textContent,
    };
  }
  async send({ to, template, subject, eventId, registrationId }) {
    const [{ id }] = await db
      .insert(emailLogs)
      .values({
        to: [to].flat().join(', '),
        template,
        subject,
        status: 'logged',
        eventId,
        registrationId,
      })
      .returning({ id: emailLogs.id });
    return { logId: id, status: 'logged', providerId: null, error: null };
  }
  async sendMany(inputs) {
    return Promise.all(inputs.map((i) => this.send(i)));
  }
}
