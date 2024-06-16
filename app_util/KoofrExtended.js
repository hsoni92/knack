const Koofr = require('koofr');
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
    const path = '/api/v2.1/search';
    const options = isString(optionsParam)
      ? { query: optionsParam }
      : optionsParam;
    console.log('options', options);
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
  }
}

module.exports = KoofrExtended;