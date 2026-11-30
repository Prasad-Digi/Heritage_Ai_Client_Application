import axios from "axios";
import { trackPromise } from "react-promise-tracker";
import {
  getOfflineData,
  setOfflineData,
  clearOfflineData,
} from "./offline-services";
import { HOSTNAME, REST_URLS } from "./endpoints";

export const HTTP_METHODS = {
  POST: "post",
  GET: "get",
  PUT: "put",
  DELETE: "delete",
};

const getToken = async () => {
  const tokens = getOfflineData("tokens");
  if (tokens === "") {
    return;
  }

  const expiredAt =
    (tokens && tokens.access && new Date(tokens.access.expires)) ||
    new Date(1970);

  if (expiredAt > new Date()) {
    return tokens?.access?.token || "";
  } else {
    return await getRefreshToken(tokens.refresh.token);
  }
};

const getRefreshToken = async (refreshToken) => {
  try {
    const response = await trackPromise(
      fetch(`${HOSTNAME}${REST_URLS.REFRESH_TOKEN}`, {
        method: "POST",
        body: JSON.stringify({
          refreshToken: refreshToken,
        }),
        headers: {
          "Content-Type": "application/json",
        },
      })
    );
    const tokens = await response.json();
    if (tokens.code === 401 || tokens.code) {
      localStorage.clear();
    } else {
      setOfflineData("tokens", tokens);
    }
    return tokens.access?.token || "";
  } catch (error) {
    console.error("Error:", error);
    return "";
  }
};

export const invokeApi = async (method, url, data, params, type) => {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${await getToken()}`,
  };

  if (params) {
    const query = new URLSearchParams(params).toString();
    url = `${url}?${query}`;
  }

  return trackPromise(
    fetch(url, {
      method,
      body: data ? JSON.stringify(data) : undefined,
      headers,
    }).then(async (response) => {
      if (response.status === 401 && url !== `${HOSTNAME}${REST_URLS.LOGIN}`) {
        clearOfflineData("user");

        window.location.href = window.location.origin + "/";
      }

      if (response.status === 204) {
        return "ok";
      }

      if (type === "blob") {
        return await response.blob();
      }

      return await response.json();
    })
  );
};

export const plainApi = async (method, url, data, params, type) => {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${await getToken()}`,
  };

  if (params) {
    const query = new URLSearchParams(params).toString();
    url = `${url}?${query}`;
  }

  return fetch(url, {
    method,
    body: data ? JSON.stringify(data) : undefined,
    headers,
  }).then(async (response) => {
    if (response.status === 401 && url !== `${HOSTNAME}${REST_URLS.LOGIN}`) {
      clearOfflineData("user");
      window.location.href = window.location.origin + "/";
    }

    if (response.status === 204) {
      return "ok";
    }

    if (type === "blob") {
      return await response.blob();
    }

    return await response.json();
  });
};

export const invokeFileApi = async (method, url, data, params) => {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${await getToken()}`,
  };

  if (params) {
    const query = new URLSearchParams(params).toString();
    url = `${url}?${query}`;
  }

  return trackPromise(
    fetch(url, {
      method,
      body: data ? JSON.stringify(data) : undefined,
      headers,
    }).then(async (response) => {
      if (response.status === 401 && url !== `${HOSTNAME}${REST_URLS.LOGIN}`) {
        clearOfflineData("user");
        window.location.href = window.location.origin + "/";
      }

      if (response.status === 204) {
        return "ok";
      }

      return response.blob();
    })
  );
};

export const progressiveInvokeApi = async (method, url, data, params) => {
  const headers = {
    Authorization: `Bearer ${await getToken()}`,
  };

  return axios({
    method,
    url,
    data,
    headers,
    params,
  }).then((response) => response);
};

export const invokeUploadFile = async (url, formData) => {
  const config = {
    timeout: 100000 * 3,
    headers: {
      "content-type": "multipart/form-data",
      Authorization: `Bearer ${await getToken()}`,
    },
  };
  return axios.post(url, formData, config);
};
