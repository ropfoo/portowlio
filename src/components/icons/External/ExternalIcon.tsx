/** Arrow for links to other pages. As a character it becomes an emoji on iOS. */
export const ExternalIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox='0 0 18 18'
    fill='none'
    xmlns='http://www.w3.org/2000/svg'
  >
    <path d='M3 15 14 4M5 3.5h9.5V13' stroke='currentColor' strokeWidth='2.5' />
  </svg>
);
