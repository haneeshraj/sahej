import { ICONS, type IconName } from '../icons/icons.ts';

interface Props {
  name: IconName;
  size?: number;
  class?: string;
  title?: string;
}

/** An icon from Sahaj's set, drawn in the current text colour. */
export function Icon({ name, size = 16, class: cls, title }: Props) {
  return (
    <svg
      class={'icon' + (cls ? ' ' + cls : '')}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden={title ? undefined : 'true'}
      role={title ? 'img' : undefined}
      dangerouslySetInnerHTML={{ __html: (title ? `<title>${title}</title>` : '') + ICONS[name] }}
    />
  );
}
