const hyperlinker = require('hyperlinker');
const path = require('path');
const _ = require('lodash');
const axios = require('axios');
const fs = require('fs');
const MongoConnect = require('./mongodb.js');
const { STORAGE_KIND } = require('./constants');

const file_path = __filename;
config_path = file_path.replace('app_util/artemis-util.js', 'local-config.json');
let config = {};
try {
    config = require(config_path);
} catch {
    console.log(`config file not found. Path: ${config_path}`);
}
const artemisdbURI = _.get(config, 'artemis.uri', '');
const artemisDB = _.get(config, 'artemis.database', '');
const artemisCollection = _.get(config, 'artemis.collection', '');
const artemisMongodb = new MongoConnect(artemisDB, artemisCollection, artemisdbURI);

const {
    fonts,
    tableRender,
    renderProgressMeter,
    getReadableFileSize,
    cacheResponse,
    statusIcon,
    retrieveCacheResponse
} = require('./common.js');
const {
    uploadFile,
    getFileLink,
    transformID,
    getAccount,
    searchFile
} = require('./dropbox.js');
const {
    getAccount: getAccountMega,
    searchFile: searchFileMega,
    getFileLink: getFileLinkMega
} = require('./mega.js');
const {
    getAccount: getAccountKoofr,
    searchFile: searchFileKoofr,
    getFileLink: getFileLinkKoofr
} = require('./koofr.js');
const {
    getAccount: getAccountPCloud
} = require('./pcloud.js');
const {
    GDrive,
} = require('./google-api.js');

function specPrinter(key, jsonObject, specPath) {
    console.log(fonts.text(`${key}:`), _.get(jsonObject, specPath, ''));
}

const columnsLayout = {
    columns: [
        {
            width: 30,
            alignment: 'left'
        },
        {
            width: 7,
            alignment: 'left'
        },
        {
            width: 70,
            alignment: 'left'
        },
        {
            width: 8,
            alignment: 'left'
        },
        {
            width: 10,
            alignment: 'left'
        },
        {
            width: 20,
            alignment: 'left'
        },
        {
            width: 8,
            alignment: 'left'
        }
    ]
};

function param_validation(paramArray, inpusExpectedArray) {
    let error = false;
    const expectedStr = inpusExpectedArray.join(', ');
    const nonEmptyParams = [];
    paramArray.forEach(param => {
        if (param !== "") {
            nonEmptyParams.push(paramArray);
        }
    });
    let providedStr = nonEmptyParams.join(', ');
    providedStr = (providedStr === "") ? "None" : providedStr;

    if (nonEmptyParams.length !== inpusExpectedArray.length) {
        error = true;
        console.log(`\n\nInsufficient Inputs:\n\nExpected Args: ${expectedStr}\nProvided: ${providedStr}\n\n`);
    }

    if (error) {
        process.exit();
    }
}


async function cluster_status() {
    const result = await artemisMongodb.status();
    await artemisMongodb.cleanup();
    const { clusterData, clusterInfo } = await cluster_data(false);
    const successfulNodes = clusterData.filter(node => {
        return _.get(node, 'status') === true;
    });
    const nodeAvailablityPercentage = Math.round(successfulNodes.length/clusterData.length * 100);
    const healthIndex = 100 - ((100 - nodeAvailablityPercentage)/2) - (clusterInfo.percentUsed/2);
    console.log(`Database: Connection ${statusIcon(result.connection)}  Database ${statusIcon(result.database)}  Collection ${statusIcon(result.collection)}`);
    console.log(`Storage: Total ${fonts.text(`${clusterInfo.totalAllocated}`, 'GREEN')}  Usage ${fonts.text(`${clusterInfo.percentUsed}%`, 'GREEN')}`);
    console.log(`Health: Nodes running ${fonts.text(`${successfulNodes.length}`, 'GREEN')}/${clusterData.length} Index ${fonts.text(`${healthIndex}%`, 'GREEN')}`);
    console.log('');
}

async function node_data(node) {
    const cacheId = 'artemis_get_data';
    let nodeData = null;
    let result = [];
    let cachedResponse = [];
    try {
        cachedResponse = await retrieveCacheResponse(cacheId);
        result = JSON.parse(cachedResponse[0].response);
    } catch (e) {
        result = await artemisMongodb.get();
        await artemisMongodb.cleanup();
        await cacheResponse(cacheId, result);
    }

    for (let index = 0; index < result.length; index++) {
        if (result[index].node === node) {
            if (result[index].type === STORAGE_KIND.DROPBOX) {
                nodeData = await getAccount(result[index].accessToken);
            }
            if (result[index].type === STORAGE_KIND.GDRIVE) {
                const gdrive = new GDrive(result[index].email, result[index].private_key);
                nodeData = await gdrive.getAccount();
            }
            if (result[index].type === STORAGE_KIND.MEGA) {
                nodeData = await getAccountMega(result[index].email, result[index].login_password);
            }
            if (result[index].type === STORAGE_KIND.KOOFR) {
                nodeData = await getAccountKoofr(result[index].email, result[index].login_password);
            }
            if (result[index].type === STORAGE_KIND.PCLOUD) {
                promises.push(getAccountPCloud(result[index].email, result[index].login_password));
            }
            break;
        }
    }
    if (!nodeData) {
        console.log(`Not a valid node name ${node}.`);
        return null;
    }
    const dbData = result.find(item => {
        return item.node === node;
    });
    _.extend(dbData, { api: nodeData })
    // console.log(dbData);
    specPrinter('Node', dbData, 'node');
    specPrinter('Type', dbData, 'type');
    specPrinter('Size', dbData, 'api.size');
    specPrinter('Storage', dbData, 'api.storageInGB');
    specPrinter('Email', dbData, 'email');
    specPrinter('Email Password', dbData, 'email_password');
    specPrinter('Enabled', dbData, 'isEnabled');
    specPrinter('Login Password', dbData, 'login_password');
    if (_.get(dbData, 'type') === STORAGE_KIND.DROPBOX) {
        specPrinter('AccessToken', dbData, 'accessToken');
    }
    return dbData;
}

async function cluster_data(enableConsole=true) {
    const cacheId = 'artemis_list_data';
    const tableData = [];
    const returnData = [];
    let result = [];
    tableData.push(["Node", "Type", "Email", "Usage", "", ""]);
    let cachedResponse = [];
    try {
        cachedResponse = await retrieveCacheResponse(cacheId);
        result = JSON.parse(cachedResponse[0].response);
    } catch (e) {
        result = await artemisMongodb.get();
        await artemisMongodb.cleanup();

        await cacheResponse(cacheId, result);
    }

    let promises = [];
    let totalAllocated = 0n;
    let totalUsed = 0n;
    const cluster = [];
    for (let index = 0; index < result.length; index++) {
        if (result[index].type === STORAGE_KIND.DROPBOX) {
            promises.push(getAccount(result[index].accessToken));
        }
        if (result[index].type === STORAGE_KIND.GDRIVE) {
            const gdrive = new GDrive(result[index].email, result[index].private_key);
            promises.push(gdrive.getAccount());
        }
        if (result[index].type === STORAGE_KIND.MEGA) {
            promises.push(getAccountMega(result[index].email, result[index].login_password));
        }
        if (result[index].type === STORAGE_KIND.KOOFR) {
            promises.push(getAccountKoofr(result[index].email, result[index].login_password));
        }
        if (result[index].type === STORAGE_KIND.PCLOUD) {
            promises.push(getAccountPCloud(result[index].email, result[index].login_password));
        }
    }

    // Execute all API requests in parallel
    const apiResponses = await Promise.all(promises);

    for (let index = 0; index < result.length; index++) {
        const nodeData = _.get(result, `[${index}]`, {});
        const apiData = _.get(apiResponses, `[${index}]`);
        const allocated = _.get(apiData, 'allocated', 0);
        const used = _.get(apiData, 'used', 0)
        totalAllocated += BigInt(allocated)
        totalUsed += BigInt(used)
        const status = apiData ? true : false;
        const percentUsed = allocated === 0 ? 0 : Number((BigInt(used) * 100n / BigInt(allocated)));
        cluster.push({
            ...result[index],
            status,
            api: apiData
        });
        returnData.push({
            status,
            node: _.get(nodeData, 'node'),
            email: _.get(nodeData, 'email'),
            accessToken: _.get(nodeData, 'accessToken'),
            allocated,
            percentUsed,
            enabled: Boolean(_.get(nodeData, 'isEnabled', false))
        });
        const enabled = _.get(nodeData, 'isEnabled', false);
        tableData.push([
            `${statusIcon(status)} ${fonts.text(nodeData.node, enabled ? 'WHITE' : 'GRAY')}`,
            _.get(nodeData, 'type', 'Unkown'),
            nodeData.email,
            `${getReadableFileSize(used)}`,
            `of ${getReadableFileSize(allocated)}`,
            `${renderProgressMeter(percentUsed)}`
        ]);
    }

    const clusterInfo = {
        totalAllocated: getReadableFileSize(totalAllocated),
        totalUsed: getReadableFileSize(totalUsed),
        percentUsed: Number((BigInt(totalUsed) * 100n / BigInt(totalAllocated)))
    }
    if (enableConsole) {
        tableRender(tableData, columnsLayout, 'Artemis Cluster');
        console.log(`Total Capacity: ${fonts.text(clusterInfo.totalAllocated, 'GREEN')} Used: ${fonts.text(clusterInfo.totalUsed, 'GREEN')} Percent: ${fonts.text(`${clusterInfo.percentUsed}%`, 'GREEN')}\n`)
    }
    return {
        clusterData: returnData,
        clusterInfo
    };
}

async function push_file(local, remote = null, nodeAlias = null) {
    console.log(`Uploading: ${local}`);
    const { clusterData } = await cluster_data(false);
    let node = {};

    const successfulNodes = clusterData.filter(node => {
        return _.get(node, 'status') === true;
    });
    console.log(successfulNodes);
    if (nodeAlias === null || nodeAlias === "") {
        node = successfulNodes[_.random(0, (successfulNodes.length - 1))];
        nodeAlias = node.node;
        console.log(`Node not specified, selected random node: ${nodeAlias} out of ${successfulNodes.length}`);
    }

    if (remote !== "") {
        if (!_.endsWith(remote, "/")) {
            remote = `${remote}/`
        }
    }

    // Append file name with remote path
    const filename = path.basename(local);
    remote = `${remote}${filename}`;
    console.log(`Pushing to: ${remote}`);

    const compositeObject = {
        sourceFilePath: local,
        destinationPath: remote,
        accessToken: node.accessToken,
        alias: node.node,
        email: node.email,
        password: "j************s",
    }

    await uploadFile(compositeObject);
    return compositeObject;
}

async function search(query, pathId = null, printable = true) {
    let result = await artemisMongodb.get();
    await artemisMongodb.cleanup();
    let promises = [];
    for (let index = 0; index < result.length; index++) {
        if (result[index].type === STORAGE_KIND.DROPBOX) {
            promises.push(searchFile(result[index].accessToken, query));
        }
        if (result[index].type === STORAGE_KIND.GDRIVE) {
            const gdrive = new GDrive(result[index].email, result[index].private_key);
            promises.push(gdrive.searchFile(query));
        }
        if (result[index].type === STORAGE_KIND.MEGA) {
            promises.push(searchFileMega(result[index].email, result[index].login_password, query));
        }
        if (result[index].type === STORAGE_KIND.KOOFR) {
            promises.push(searchFileKoofr(result[index].email, result[index].login_password, query));
        }
    }
    promises = await Promise.allSettled(promises);
    let matchResults = promises.map((promise, index) => {
        let matches = _.get(promise, 'value.matches', []);
        if (matches.length > 0) {
            matches = matches.map(item => {
                if (result[index].type === STORAGE_KIND.DROPBOX) {
                    Object.assign(item, {
                        accessToken: result[index].accessToken,
                        node: result[index].node,
                        type: result[index].type,
                        location: `${result[index].node}:/${item.metadata.path_display}`,
                        email: result[index].email,
                        ...item.metadata
                    });
                }
                if (result[index].type === STORAGE_KIND.GDRIVE) {
                    Object.assign(item, {
                        accessToken: result[index].private_key,
                        node: result[index].node,
                        type: result[index].type,
                        location: `${result[index].node}:/${item.path_display}`,
                        // location: `${result[index].node}:/${item.metadata.path_display}`,
                        email: result[index].email,
                        ...item.metadata
                    });
                }
                if (result[index].type === STORAGE_KIND.MEGA) {
                    Object.assign(item, {
                        accessToken: result[index].login_password,
                        node: result[index].node,
                        type: result[index].type,
                        location: `${result[index].node}:/${item.path_display}`,
                        email: result[index].email,
                        ...item.metadata
                    });
                }
                if (result[index].type === STORAGE_KIND.KOOFR) {
                    Object.assign(item, {
                        accessToken: result[index].login_password,
                        node: result[index].node,
                        type: result[index].type,
                        location: `${result[index].node}:/${item.path_display}`,
                        email: result[index].email,
                        ...item.metadata
                    });
                }
                delete item.metadata;
                return item;
            })
        }
        return matches;
    });
    matchResults = _.flatten(matchResults);
    if (pathId) {
        matchResults = matchResults.filter(item => {
            // return (transformID(item.id) === pathId);
            return (JSON.stringify(item).toLowerCase().includes(pathId.toLowerCase()));
        });
    }
    if (printable) {
        const tableData = [];
        tableData.push(['', '', '']);
        matchResults.forEach(item => {
            const [ node, filepath ] = item.location.split('://');
            tableData.push([
                `${fonts.text(`${node}://`, 'WHITE')}${filepath}`,
                fonts.text(getReadableFileSize(item.size), 'GREEN'),
                fonts.text(transformID(item.id), 'GRAY')
            ]);
        });
        const columnsLayoutSearch = {
            columns: [
                {
                    width: 150,
                    alignment: 'left'
                },
                {
                    width: 7,
                    alignment: 'left'
                },
                {
                    width: 20,
                    alignment: 'left'
                }
            ]
        };
        tableRender(tableData, columnsLayoutSearch, 'Database Backups');
    }
    return matchResults;
}

async function shareLink(query, pathId, printable = true) {
    let link = null;
    console.log('\n');
    console.log(fonts.text(`Seaching Clusters with:`), query);
    console.log('\n');
    const results = await search(query, pathId, false);
    console.log('results', results);
    if (results.length === 0) {
        console.error('No results found');
    } else if (results.length > 1) {
        console.error('Too many results');
    } else {
        try {
            let response = {}
            if (results[0].type === STORAGE_KIND.DROPBOX) {
                response = await getFileLink(results[0].accessToken, results[0].path_display);
                // For already existing links
                if (Object.prototype.hasOwnProperty.call(response, 'links')) {
                    const links = _.get(response, 'links', []);
                    const linkData = links.find(sharedMetadata => {
                        return (sharedMetadata.path_lower.includes(query.toLowerCase()))
                    });
                    response = linkData;
                }
                link = _.get(response, 'url');
                if (printable) {
                    console.log(`[${fonts.text(results[0].node, 'GREEN')}] ${results[0].path_display} ${fonts.text(getReadableFileSize(results[0].size), 'GREEN')}    ${fonts.text(transformID(results[0].id), 'GRAY')} ${hyperlinker(`Download`, link)}`);
                }
            }
            if (results[0].type === STORAGE_KIND.GDRIVE) {
                const gdrive = new GDrive(results[0].email, results[0].accessToken);
                link = await gdrive.getSharedLink(results[0].id);
                if (printable) {
                    console.log(`[${fonts.text(results[0].node, 'GREEN')}] ${results[0].path_display} ${fonts.text(getReadableFileSize(results[0].size), 'GREEN')}    ${fonts.text(transformID(results[0].id), 'GRAY')} ${hyperlinker(`Download`, link)}`);
                }
            }
            if (results[0].type === STORAGE_KIND.MEGA) {
                link = await getFileLinkMega(results[0].email, results[0].accessToken, results[0].id);
                if (printable) {
                    console.log(`[${fonts.text(results[0].node, 'GREEN')}] ${results[0].path_display} ${fonts.text(getReadableFileSize(results[0].size), 'GREEN')}    ${fonts.text(transformID(results[0].id), 'GRAY')} ${hyperlinker(`Download`, link)}`);
                }
            }
            if (results[0].type === STORAGE_KIND.KOOFR) {
                link = await getFileLinkKoofr(results[0].email, results[0].accessToken, results[0].path);
                if (printable) {
                    console.log(`[${fonts.text(results[0].node, 'GREEN')}] ${results[0].path_display} ${fonts.text(getReadableFileSize(results[0].size), 'GREEN')}    ${fonts.text(transformID(results[0].id), 'GRAY')} ${hyperlinker(`Download`, link)}`);
                }
            }
        } catch(e) {
            console.error(e);
        }
    }
    return link;

}


async function downloadFile(query, pathId = null, fileSavePath = null, printable = true) {
    let downloadURL = await shareLink(query, pathId, false);
    if (!downloadURL) {
        console.error('Error downloading the file:', 'Unable to fetch download URL.');
        return;
    }
    if (downloadURL) {
        downloadURL = downloadURL.replace('dl=0', 'dl=1');
    }
    if (!fileSavePath) {
        fileSavePath = path.basename(new URL(downloadURL).pathname);
    }

    try {
        const response = await axios({
            url: downloadURL,
            method: 'GET',
            responseType: 'stream',
        });

        const writer = fs.createWriteStream(fileSavePath);
        response.data.pipe(writer);

        await new Promise((resolve, reject) => {
            writer.on('finish', resolve);
            writer.on('error', reject);
        });
        if (printable) {
            console.log(`File downloaded successfully. Path: ${fileSavePath}`);
        }
    } catch (error) {
        console.error('Error downloading the file:', error);
    }
}

module.exports = {
    push_file,
    node_data,
    cluster_data,
    cluster_status,
    search,
    param_validation,
    shareLink,
    downloadFile
};
