import { OWL_PATH, OWL_VIEWBOX } from './owlShape';

export const OwlIcon: React.FC = () => (
  <svg
    width='30'
    height='30'
    viewBox={`0 0 ${OWL_VIEWBOX.width} ${OWL_VIEWBOX.height}`}
    fill='none'
    xmlns='http://www.w3.org/2000/svg'
  >
    <path d={OWL_PATH} fill='white' />
  </svg>
);
