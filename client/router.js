import { installHome } from './screens/home/index.js';

export function createScreenRouter({ homeActions }) {
  return {
    home: installHome(homeActions),
  };
}
