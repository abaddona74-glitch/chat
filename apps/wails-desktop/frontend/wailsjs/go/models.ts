export namespace main {
	
	export class DetectedActivity {
	    name: string;
	    text: string;
	    emoji: string;
	    details: string;
	    steamAppId?: number;
	
	    static createFrom(source: any = {}) {
	        return new DetectedActivity(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.text = source["text"];
	        this.emoji = source["emoji"];
	        this.details = source["details"];
	        this.steamAppId = source["steamAppId"];
	    }
	}
	export class InviteGame {
	    name: string;
	    steamAppId: number;
	    running: boolean;
	
	    static createFrom(source: any = {}) {
	        return new InviteGame(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.steamAppId = source["steamAppId"];
	        this.running = source["running"];
	    }
	}
	export class MonitorAuth {
	    token: string;
	    serverUrl: string;
	
	    static createFrom(source: any = {}) {
	        return new MonitorAuth(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.token = source["token"];
	        this.serverUrl = source["serverUrl"];
	    }
	}
	export class MonitorStatus {
	    installed: boolean;
	    running: boolean;
	    state: string;
	    exePath: string;
	    dataDir: string;
	    hasAuth: boolean;
	    queued: number;
	    lastLog: string;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new MonitorStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.installed = source["installed"];
	        this.running = source["running"];
	        this.state = source["state"];
	        this.exePath = source["exePath"];
	        this.dataDir = source["dataDir"];
	        this.hasAuth = source["hasAuth"];
	        this.queued = source["queued"];
	        this.lastLog = source["lastLog"];
	        this.error = source["error"];
	    }
	}
	export class ProxyConfig {
	    enabled: boolean;
	    type: string;
	    host: string;
	    port: string;
	
	    static createFrom(source: any = {}) {
	        return new ProxyConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.enabled = source["enabled"];
	        this.type = source["type"];
	        this.host = source["host"];
	        this.port = source["port"];
	    }
	}
	export class RemoteControlStart {
	    token: string;
	    hotkey: string;
	    error: string;
	
	    static createFrom(source: any = {}) {
	        return new RemoteControlStart(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.token = source["token"];
	        this.hotkey = source["hotkey"];
	        this.error = source["error"];
	    }
	}
	export class ZeroTierNetwork {
	    id: string;
	    name: string;
	    ip: string;
	    status: string;
	    type?: string;
	    assignedAddresses?: string[];
	
	    static createFrom(source: any = {}) {
	        return new ZeroTierNetwork(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.ip = source["ip"];
	        this.status = source["status"];
	        this.type = source["type"];
	        this.assignedAddresses = source["assignedAddresses"];
	    }
	}

}

export namespace remotecontrol {
	
	export class Event {
	    t: string;
	    x: number;
	    y: number;
	    b: number;
	    d: boolean;
	    wx: number;
	    wy: number;
	    c: string;
	
	    static createFrom(source: any = {}) {
	        return new Event(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.t = source["t"];
	        this.x = source["x"];
	        this.y = source["y"];
	        this.b = source["b"];
	        this.d = source["d"];
	        this.wx = source["wx"];
	        this.wy = source["wy"];
	        this.c = source["c"];
	    }
	}

}

