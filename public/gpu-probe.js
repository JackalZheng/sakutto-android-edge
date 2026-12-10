(() => {
  const reply = (payload) => {
    try {
      parent.postMessage({ source: 'sakutto-gpu-probe', ...payload }, '*');
    } catch (e) {}
  };
  const empty = {
    present: false,
    maxBufferSize: null,
    maxStorageBufferBindingSize: null,
    maxComputeWorkgroupStorageSize: null,
    maxComputeInvocationsPerWorkgroup: null,
    vendor: null,
    architecture: null,
    device: null,
    description: null,
    fallbackAdapter: null,
    shaderF16: false,
    subgroups: false,
    subgroupMinSize: null,
    subgroupMaxSize: null,
    features: [],
    adapterAttempts: [],
    dotProduct: false,
    error: null,
  };
  const gpu = navigator.gpu;
  if (!gpu) {
    reply(empty);
    return;
  }
  // Chromium ignores powerPreference on Windows (crbug.com/369219127), so after an empty answer
  // there the next preference would repeat it and log another native "No available adapters.".
  let windows = false;
  try {
    windows = /Windows/.test(navigator.userAgent || '');
  } catch (e) {}
  const preferences = ['high-performance', 'default', 'low-power'];
  const attempts = [];
  let lastError = null;
  const featureNames = (adapter) => {
    const names = [];
    try {
      if (adapter && adapter.features) {
        for (const name of adapter.features) names.push(String(name));
      }
    } catch (e) {}
    names.sort();
    return names;
  };
  const snapshot = (adapter) => {
    const limits = adapter && adapter.limits ? adapter.limits : {};
    const info = adapter && adapter.info ? adapter.info : {};
    const features = featureNames(adapter);
    const has = (name) => features.indexOf(name) !== -1;
    const fallback =
      adapter && typeof adapter.isFallbackAdapter === 'boolean'
        ? adapter.isFallbackAdapter
        : typeof info.isFallbackAdapter === 'boolean'
          ? info.isFallbackAdapter
          : null;
    const featuresObj = gpu.wgslLanguageFeatures;
    const dotProduct = Boolean(featuresObj && featuresObj.has('packed_4x8_integer_dot_product'));
    return {
      present: true,
      maxBufferSize: typeof limits.maxBufferSize === 'number' ? limits.maxBufferSize : null,
      maxStorageBufferBindingSize:
        typeof limits.maxStorageBufferBindingSize === 'number'
          ? limits.maxStorageBufferBindingSize
          : null,
      maxComputeWorkgroupStorageSize:
        typeof limits.maxComputeWorkgroupStorageSize === 'number'
          ? limits.maxComputeWorkgroupStorageSize
          : null,
      maxComputeInvocationsPerWorkgroup:
        typeof limits.maxComputeInvocationsPerWorkgroup === 'number'
          ? limits.maxComputeInvocationsPerWorkgroup
          : null,
      vendor: info.vendor || null,
      architecture: info.architecture || null,
      device: info.device || null,
      description: info.description || null,
      fallbackAdapter: fallback,
      shaderF16: has('shader-f16'),
      subgroups: has('subgroups'),
      subgroupMinSize: typeof info.subgroupMinSize === 'number' ? info.subgroupMinSize : null,
      subgroupMaxSize: typeof info.subgroupMaxSize === 'number' ? info.subgroupMaxSize : null,
      features,
      adapterAttempts: attempts.slice(),
      dotProduct,
    };
  };
  const request = async (preference) => {
    attempts.push(preference);
    try {
      if (preference === 'default') return await gpu.requestAdapter();
      return await gpu.requestAdapter({ powerPreference: preference });
    } catch (e) {
      // One failing option set must not stop the next one, or the reply.
      lastError = e && e.message ? String(e.message) : String(e);
      return null;
    }
  };
  const pick = async () => {
    let first = null;
    for (let i = 0; i < preferences.length; i += 1) {
      const adapter = await request(preferences[i]);
      if (!adapter) {
        if (windows) break;
        continue;
      }
      if (!first) first = adapter;
      const features = featureNames(adapter);
      const fallback =
        adapter.isFallbackAdapter === true ||
        (adapter.info && adapter.info.isFallbackAdapter === true);
      if (fallback) continue;
      if (features.indexOf('shader-f16') !== -1) return adapter;
    }
    return first;
  };
  const emptyReply = () => reply({ ...empty, adapterAttempts: attempts.slice(), error: lastError });
  pick()
    .then((adapter) => {
      if (!adapter) {
        emptyReply();
        return;
      }
      reply(snapshot(adapter));
    })
    // A throw while reading the adapter must still answer, or the caller waits out its timer.
    .catch(emptyReply);
})();
