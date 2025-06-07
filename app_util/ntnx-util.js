process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
const axios = require('axios');
const { get } = require('lodash');
const {
    tableRender
} = require('./common.js');

const columnsLayout = {
    columns: [
        {
            width: 30,
            alignment: 'left'
        },
        {
            width: 20,
            alignment: 'left'
        },
        {
            width: 100,
            alignment: 'left'
        }
    ]
};

const staticIps = async (id, onlyFree=false) => {
    let stipurl = `https://rdm.eng.nutanix.com/api/v1/deployments?raw_query={%22_id%22:{%22$oid%22:%22${id}%22}}&only=allocated_resource.static_ips`;
    const response = await axios({ method: 'get', url: stipurl, headers: { }});
    const ips = get(response, 'data.data[0].allocated_resource.static_ips', []);
    const bktUnused = [];
    const bktUsed = [];
    ips.forEach(ip => {
        if (onlyFree) {
            if (ip.used === false) {
                bktUnused.push(ip.ipaddress);
            } else {
                bktUsed.push(ip.ipaddress);
            }
        } else {
            bktUnused.push(ip.ipaddress);
        }
    });
    return bktUnused;
};

const getOIDSpecs = async (oid) => {
    const mainUrl = `https://rdm.eng.nutanix.com/api/v1/deployments/${oid}`;
    let response = await axios({ method: 'get', url: mainUrl, headers: { }});
    response = response.data.data;
    // console.log('-----------');
    // console.log(JSON.stringify(response.data.data));
    return response;
}

const rdmGetDeployments = async () => {
    const mainUrl = "https://rdm.eng.nutanix.com/api/v1/filter/scheduled_deployments?expand=created_by&limit=25&raw_query=%7B%22%24and%22%3A%5B%7B%22%24or%22%3A%5B%7B%22created_by%22%3A%7B%22%24in%22%3A%5B%7B%22%24oid%22%3A%225cb6bac56c9ece1fa35cbfa4%22%7D%5D%7D%7D%2C%7B%22client.owner%22%3A%7B%22%24in%22%3A%5B%22himanshu.soni%22%5D%7D%7D%5D%7D%2C%7B%22status%22%3A%7B%22%24in%22%3A%5B%22SUCCESS%22%2C%22PROCESSING%22%2C%22PENDING%22%2C%22PRE_PENDING%22%2C%22REQUESTING_RESOURCES%22%2C%22RESOURCES_ALLOCATED%22%2C%22REQUESTING_SOFTWARE_RESOURCES%22%2C%22PROVISIONING_SOFTWARE_RESOURCES%22%2C%22SOFTWARE_RESOURCES_ALLOCATED%22%2C%22PROVISIONING_RESOURCES%22%2C%22UPDATING_DEPLOYMENTS_WITH_ALLOCATED_RESOURCES%22%2C%22UPDATED_DEPLOYMENTS_WITH_ALLOCATED_RESOURCES%22%5D%7D%7D%5D%7D&sort=-created_at&start=0";

    let response = await axios({ method: 'get', url: mainUrl, headers: { }});
    response = get(response, 'data.data', []);
    const tableData = [];
    tableData.push(["Setup", "IP", "Free IPs"]);
    for (let index = 0; index < response.length; index++) {
        const item = response[index];
        const oid = get(item, 'deployments[0].$oid', null);
        const deploymentSpec = await getOIDSpecs(oid);
        const staticIpList = await staticIps(oid, true);
        const peIP = get(deploymentSpec, 'allocated_resource.svm_ip');
        const deploymentPercentage = get(item, 'percentage_complete', 0);
        const deploymentStatus = get(item, 'status');
        let status = 'DOWN';
        if (deploymentStatus === 'SUCCESS' && deploymentPercentage === 100) { status = 'UP' };
        tableData.push([`${status} ${get(item, 'name')}`, `${peIP}`, staticIpList.join(', ')]);
    }
    tableRender(tableData, columnsLayout, 'RDM Clusters');
    // console.log('response', JSON.stringify(response));
    return response;
}

// rdmGetDeployments();