import { isApiError } from "@/api/call";

import { errorActionTypes as $ } from "./error.types";

const INITIAL_STATE = {
	msg: "",
	status: null,
	id: null,
};

const errorReducer = (state = INITIAL_STATE, action) => {
	switch (action.type) {
		case $.GET_ERROR: {
			const { response, message } = action.payload;
			if (isApiError(action.payload))
				return {
					msg: action.payload.body?.error?.message ?? action.payload.message,
					status: action.payload.status,
					id: undefined,
				};
			else if (response)
				return {
					msg: response.data?.error?.message,
					status: response.status,
					id: response.id,
				};
			else if (message) {
				return {
					msg: message,
					status: null,
					id: "UNKNOWN_ERROR",
				};
			} else
				return {
					msg: action.payload,
					status: null,
					id: "UNKNOWN_ERROR",
				};
		}

		case $.CLEAR_ERROR: {
			return {
				msg: "",
				status: null,
				id: null,
			};
		}
		default:
			return state;
	}
};

export default errorReducer;
