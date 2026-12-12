/** Modal asking for the student's name and group before exporting the PDF. Values live only in memory. */
import { t } from '../i18n';
import { h } from './dom';

export interface StudentInfo {
  name: string;
  group: string;
}

let remembered: StudentInfo = { name: '', group: '' };

export function askStudentInfo(): Promise<StudentInfo | null> {
  return new Promise((resolve) => {
    const name = h('input', { type: 'text', class: 'text-input', id: 'pdf-name', maxlength: 80, value: remembered.name, autocomplete: 'off' });
    const group = h('input', { type: 'text', class: 'text-input', id: 'pdf-group', maxlength: 30, value: remembered.group, placeholder: t.pdf.groupPlaceholder, autocomplete: 'off' });
    const form = h(
      'form',
      { method: 'dialog', class: 'dialog-form' },
      h('h2', {}, t.pdf.dialogTitle),
      h('label', { class: 'field-label', for: 'pdf-name' }, t.pdf.name),
      name,
      h('label', { class: 'field-label', for: 'pdf-group' }, t.pdf.group),
      group,
      h('p', { class: 'note' }, t.pdf.dialogNote),
      h(
        'div',
        { class: 'dialog-actions' },
        h('button', { class: 'tool', type: 'button', value: 'cancel', onclick: () => dialog.close('cancel') }, t.pdf.cancel),
        h('button', { class: 'tool primary', type: 'submit', value: 'ok' }, t.pdf.confirm),
      ),
    );
    const dialog = h('dialog', { class: 'dialog' }, form);
    dialog.addEventListener('close', () => {
      const ok = dialog.returnValue === 'ok';
      const info = { name: name.value.trim(), group: group.value.trim() };
      dialog.remove();
      if (ok) remembered = info;
      resolve(ok ? info : null);
    });
    document.body.append(dialog);
    dialog.showModal();
    name.focus();
  });
}
