// Opens a HEIC photo away from the screen, so the app keeps responding. Sends back plain pixels.
importScripts("../vendor/libheif/libheif-bundle.js");
onmessage = async ({ data }) => {
  try {
    const lib = await libheif(), all = new lib.HeifDecoder().decode(data), im = all.find((x) => x.is_primary?.()) || all[0];
    if (!im) throw new Error("no picture inside");
    const width = im.get_width(), height = im.get_height();
    const px = await new Promise((ok, no) => im.display({ data: new Uint8ClampedArray(width * height * 4), width, height }, (d) => (d ? ok(d.data) : no(new Error("not readable")))));
    postMessage({ width, height, px }, [px.buffer]);
  } catch (e) { postMessage({ error: String(e?.message || e) }); }
};
