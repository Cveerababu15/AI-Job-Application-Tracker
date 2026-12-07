import API from "./api.js";

export const loginUser = (data) => API.post("/auth/login", data);
export const registerUser = (data) => API.post("/auth/register", data);
export const demoLogin = () => API.post("/auth/demo");