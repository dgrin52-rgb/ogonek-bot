const states = new Map();

export const setState = (id, state) => states.set(id, state);
export const getState = (id) => states.get(id);
export const clearState = (id) => states.delete(id);
