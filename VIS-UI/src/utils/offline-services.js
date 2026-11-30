export const setOfflineData = (key, data) => {
  if (data !== "" && data !== null && data !== undefined) {
    localStorage.setItem(`ESM:${key}`, JSON.stringify(data));
  }
};

export const getOfflineData = (key) => {
  const data = localStorage.getItem(`ESM:${key}`);
  if (data !== "" && data !== null && data !== undefined) {
    try {
      return JSON.parse(data);
    } catch (error) {
      console.error(`Error parsing localStorage key ${key}:`, error);
      return "";
    }
  } else {
    return "";
  }
};

export const clearOfflineData = (key) => {
  localStorage.removeItem(`ESM:${key}`);
};

export const clearSpidleOfflineData = (startsWith) => {
  const myLength = startsWith.length;
  Object.keys(localStorage).forEach((key) => {
    if (key.substring(0, myLength) === startsWith) {
      localStorage.removeItem(key);
    }
  });
};