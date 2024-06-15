const Docker = require('dockerode');
const { get, isNil } = require('lodash');
// https://www.npmjs.com/package/dockerode
// https://docs.docker.com/engine/api/v1.37/#tag/Container/operation/ContainerCreate
// https://docs.docker.com/engine/api/v1.37/#tag/Container/operation/ContainerStart

// Create a Docker instance
// To check socket
// sudo lsof -U | grep docker
// const socketPath = '///var/run/docker.sock';
const socketPath = '/Users/himanshu.soni/.rd/docker.sock';
const docker = new Docker({ socketPath });

// Function to check if container service is up and working
const isContainerServiceUp = async () => {
    try {
        const info = await docker.info();
        return true;
    } catch (err) {
        return false;
    }
}

// Function to list containers
const listContainers = async () => {
    try {
        const containers = await docker.listContainers({all: true});
        return containers;
    } catch (error) {
        throw new Error('Error listing containers: ' + error.message);
    }
};

// Function to get container Id
const getContainerId = async (containerName, silent = false) => {
    const lst = await listContainers();
    const containerObj = lst.find(item => {
        return item.Names.includes(`/${containerName}`);
    });
    const idx = get(containerObj, 'Id');
    if (isNil(idx)) {
        if (!silent) {
            throw new Error(`Container ${containerName} not found`);
        }
    }
    return idx;
};

// Function to get container stats
const getContainerStats = async (containerName, silent = false) => {
    const lst = await listContainers();
    let containerObj = lst.find(item => {
        return item.Names.includes(`/${containerName}`);
    });
    if (isNil(containerObj)) {
        if (!silent) {
            throw new Error(`Container ${containerName} not found`);
        }
    }
    return containerObj;
};

const containerExists = async (containerName) => {
    const idx = await getContainerId(containerName, true);
    return !isNil(idx);
}

// Function to create a container
const createContainer = async (options) => {
    const cleanup = get(options, 'cleanup', false);
    const start = get(options, 'start', false);

    try {
        if (cleanup) {
            await deleteContainer(options.name, true);
        } else {
            const exists = await containerExists(options.name);
            if (exists) {
                return null;
            }
        }
        const container = await docker.createContainer(options);
        if (start) {
            await container.start();
        }
        return container;
    } catch (error) {
        throw new Error('Error creating container: ' + error.message);
    }
};

// Function to update a container
const updateContainer = async (containerName, options) => {
    try {
        const containerId = await getContainerId(containerName)
        const container = docker.getContainer(containerId);
        await container.update(options);
    } catch (error) {
        throw new Error('Error updating container: ' + error.message);
    }
};

// Function to delete a container
const deleteContainer = async (containerName, silent = false) => {
    try {
        const containerId = await getContainerId(containerName)
        const container = await docker.getContainer(containerId);
        await container.remove({ force: true });
        const exists = await containerExists(containerName);
        if (exists) { throw new Error('Delete failed'); }
    } catch (error) {
        if (!silent) {
            throw new Error('Error deleting container: ' + error.message);
        }
    }
};

// Function to list images
const listImages = async () => {
    try {
        const images = await docker.listImages();
        return images;
    } catch (error) {
        throw new Error('Error listing images: ' + error.message);
    }
};

module.exports = {
    isContainerServiceUp,
    createContainer,
    updateContainer,
    deleteContainer,
    listContainers,
    getContainerId,
    getContainerStats,
    listImages,
};
