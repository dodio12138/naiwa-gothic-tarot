// 危机识别：识别词在 data/safety.json，和运行时（ai/runtime/）共用一份。会有误判，所以只用来提示，不拦人
import { crisis } from '../data/safety.json';

const RE = crisis.map((p) => new RegExp(p, 'i'));
export const inCrisis = (text) => !!text && RE.some((r) => r.test(text));
