import { createReceiver } from '../lib/receiver.mjs';

const v=process.env;
export default {
  fetch(request) {
    return createReceiver({
      enabled: v.SPV_PROBE_ENABLED === 'true',
      secret: v.SPV_PROBE_META_SECRET,
      token: v.SPV_PROBE_VERIFY_TOKEN,
      account: v.SPV_PROBE_ACCOUNT,
      line: v.SPV_PROBE_LINE,
      testPhone: v.SPV_PROBE_TEST_PHONE,
      marker: v.SPV_PROBE_MARKER,
      start: Number(v.SPV_PROBE_START),
      end: Number(v.SPV_PROBE_END),
    }, {
      receipt: ({kind}) => console.info('spv_whatsapp_probe', kind),
    })(request);
  },
};
