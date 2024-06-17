const Koofr = require('koofr');
const fs = require('fs');
const FormData = require('form-data');

const { isString } = require('lodash');

class KoofrExtended extends Koofr {
  constructor(endpoint) {
    super(endpoint);
  }

  searchFiles(optionsParam) {
    // query: gallery
    // offset: 0
    // limit: 256
    // sortField: name
    // sortDir: asc
    // mountId: 12341234 - 1234 - 1234 - 1234 - 123412341234
    // path: /example/path
    // contentType: text / plain
    // fileType: file
    // tag: priority = low
    const url = '/api/v2.1/search';
    const options = isString(optionsParam)
      ? { query: optionsParam }
      : optionsParam;
    return this.request('GET', url, options)
      .then((res) => {
        if (res.statusCode !== 200) {
          throw res;
        }
        return res.json;
      })
      .catch((err) => {
        console.error(err);
      });
  };

  linksCreate(mountId, path) {
    const url = `/api/v2.1/mounts/${mountId}/links`;
    return this.request('POST', url, {
      json: {
        path
      }
    })
      .then((res) => {
        if (![200, 201].includes(res.statusCode)) {
          throw res;
        }
        return res.json;
      })
      .catch((err) => {
        console.error(err);
      });
  };

  linksList(mountId, options = {}) {
    const path = `/api/v2.1/mounts/${mountId}/links`;
    return this.request('GET', path, options)
      .then((res) => {
        if (res.statusCode !== 200) {
          throw res;
        }
        return res.json;
      })
      .catch((err) => {
        console.error(err);
      });
  };

  // Function to upload a file
  filesUpload(mountId, filePath, filename, options = {}) {
    const url = `/api/v2.1/mounts/${mountId}/files/put`;

    // Example headers based on your curl request
    const headers = {
      'accept': 'application/json; charset=utf-8',
      'content-type': `multipart/form-data; boundary=${FormData.DEFAULT_BOUNDARY}`, // Use form-data boundary
    };

    // Create FormData object
    const formData = new FormData();
    formData.append('file', fs.createReadStream(filePath), { filename });

    // Append additional form fields
    formData.append('path', options.path || '/');
    formData.append('info', options.info || true);
    formData.append('overwrite', options.overwrite || false);
    formData.append('overwriteIfModified', options.overwriteIfModified || 0);
    formData.append('overwriteIfSize', options.overwriteIfSize || 0);
    formData.append('overwriteIfHash', options.overwriteIfHash || '');
    formData.append('overwriteIgnoreNonexistent', options.overwriteIgnoreNonexistent || false);
    formData.append('autorename', options.autorename || false);
    formData.append('modified', options.modified || Date.now());
    formData.append('tags', options.tags || '');

    // Assuming `this.request` method handles HTTP requests similarly to Axios or Fetch API
    return this.request('POST', url, {
      headers: formData.getHeaders(), // Get headers from FormData object
      body: formData, // Pass FormData object as the body
    })
    .then((res) => {
      if (![200, 201].includes(res.statusCode)) {
        throw new Error(`Failed to upload file: ${res.body}`);
      }
      return res.json(); // Adjust based on API response format
    })
    .catch((err) => {
      console.error('Error uploading file:', err);
      throw err;
    });
  }
}

// List links, GET
// curl 'https://app.koofr.net/api/v2.1/mounts/6bb69bca-9c17-4d27-b921-7534346f42c7/links' \
//   -H 'accept: application/json; charset=utf-8' \
//   -H 'accept-language: en-US,en;q=0.9' \
//   -H 'cookie: PLAY_SESSION=e92be694d1c16c24af445b670cef62462af057f2-cookieId=251d66d9-04fe-4678-8451-c6c2bb7139ea&sessionId=aad7e500-c1d6-455d-9165-ca40ed4e3ec1&ssu=true&timeStamp=1721248649982&updated=1718519322012&userId=c40d8e90-476c-4695-864b-54ebcc34f16d&validity=2678400000' \
//   -H 'priority: u=1, i' \
//   -H 'referer: https://app.koofr.net/developers/api' \
//   -H 'sec-ch-ua: "Google Chrome";v="125", "Chromium";v="125", "Not.A/Brand";v="24"' \
//   -H 'sec-ch-ua-mobile: ?0' \
//   -H 'sec-ch-ua-platform: "macOS"' \
//   -H 'sec-fetch-dest: empty' \
//   -H 'sec-fetch-mode: cors' \
//   -H 'sec-fetch-site: same-origin' \
//   -H 'user-agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

// Share link CURL : POST
// curl 'https://app.koofr.net/api/v2.1/mounts/6bb69bca-9c17-4d27-b921-7534346f42c7/links' \
//   -H 'accept: application/json; charset=utf-8' \
//   -H 'accept-language: en-US,en;q=0.9' \
//   -H 'content-type: application/json; charset=utf-8' \
//   -H 'cookie: PLAY_SESSION=e92be694d1c16c24af445b670cef62462af057f2-cookieId=251d66d9-04fe-4678-8451-c6c2bb7139ea&sessionId=aad7e500-c1d6-455d-9165-ca40ed4e3ec1&ssu=true&timeStamp=1721248649982&updated=1718519322012&userId=c40d8e90-476c-4695-864b-54ebcc34f16d&validity=2678400000' \
//   -H 'origin: https://app.koofr.net' \
//   -H 'priority: u=1, i' \
//   -H 'referer: https://app.koofr.net/developers/api' \
//   -H 'sec-ch-ua: "Google Chrome";v="125", "Chromium";v="125", "Not.A/Brand";v="24"' \
//   -H 'sec-ch-ua-mobile: ?0' \
//   -H 'sec-ch-ua-platform: "macOS"' \
//   -H 'sec-fetch-dest: empty' \
//   -H 'sec-fetch-mode: cors' \
//   -H 'sec-fetch-site: same-origin' \
//   -H 'user-agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36' \
//   --data-raw $'{\n  "path": "/My videos/gallery_14.jpg"\n}'

module.exports = KoofrExtended;