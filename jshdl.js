window.jshdl = (function(){
let jshdl = {}; // this programming paradigm allows you to create private functions in javascript. This is a self calling function that adds functions and variables to the jshdl object, which will be returned, and everything else is private by default.

/*
Here's a list of functions available in the jshdl object:

runTopModule(callString, sourceCode)
	sourceCode: See the specifications for valid source code.
	callString: The same line of code you would use to call the top module if you were calling it inside another module. Again, see the specifications for valid source code for more details. Note that the top module cannot have inputs or outputs.
	This function calls the top module from the sourceCode in the way specified by the callString, setting it up to be simulated/monotored by the other functions, seen below.
	
	
updateWaves(t)
	t: an integer representing the current time.
	This function updates the waveforms at the given time with the current values of all waves. 
	
reset()
	resets all registers to 0 and all arrays to x

step()
	activates the clock
	
	
setVar(varName, value)
	varName: the path to the variable name including the variable name
	value: the value you want to set the variable to
	Sets the given variable to the given value. For example, if your top module was named Top, and Top called an accumulator module named Acc, and that accumulator called a register called accReg, and that register had an internal variable called amount, and you wanted to set it to 7, you would type setVar("Top/Acc/accReg/amount", 7);



You also get a few other functions that are added to native javascript objects.
String.words()
	This function will return a list of words in the given string. For example,
			("   Hello,   world ").words()
		will return
			["Hello,", "world"]

ctx.showWaves(waveOptions, x, y, w, h)
	waveOptions: an n by 3 2d array of options. each sub-array must be of the form: [waveName, radix, padstart]
			waveName: the name of the wave with the path. Like "Top/Acc/accReg/amount" in the example for setVar
			radix: the radix you want the given wave to be labeled with
			padstart: whether or not you want the leading 0s when labeling the wave. For example, labeling a 64 bit variable containing the value 9 in hexadecimal would look like 0000000000000009 if this variable were set to true. realistically this is only recommended for small variables but you do you.
		x: the x-coordinate of the upper left corner of where to draw
		y: the y-coordinate of the upper left corner of where to draw
		w: the width of the region to draw on
		h: the height of the region to draw on
		Draws and labels all the given waves with each set of given options within the given rectangular space. It divvies up the given space evenly amongst all of the waves it has to draw.

*/

let varSizes = {};
let vars = {};
let prevVars = {};

let ffs = [];
let combs = [];
let arrs = [];

function runTopModule(callString, sourceCode){
	moduleList = parse(sourceCode);
	let top = getModule(callString, moduleList);
	runModule(callString.words()[1], top, moduleList);
}
jshdl.runTopModule = runTopModule;
function runModule(path, module, modules){ // call with path including module name
	for(let i = 1; i < module.length; i++){
		let words = module[i].words();
		if(words.length == 0) continue;
		switch(words[0]){
			case "in":
				for(let j = 1; j < words.length; j++){
					let bracketIndices = [
						words[j].indexOf("["),
						words[j].indexOf("]"),
					];
					bracketIndices.push(words[j].indexOf("[", bracketIndices[0]+1));
					bracketIndices.push(words[j].indexOf("]", bracketIndices[1]+1));
					if(bracketIndices[0] == -1){
						declareVar(path, words[j], 1);
					}else if(bracketIndices[2] == -1){
						declareVar(path, words[j].slice(0, bracketIndices[0]), Number(words[j].slice(bracketIndices[0]+1, bracketIndices[1])));
					}else{
						throw new Error("array cannot be input in module "+module[0][0]+", line "+(i+module[0][2])+": \""+module[i]+"\"");
					}
				}
				break;
			case "out":
				for(let j = 1; j < words.length; j++){
					let bracketIndices = [
						words[j].indexOf("["),
						words[j].indexOf("]"),
					];
					bracketIndices.push(words[j].indexOf("[", bracketIndices[0]+1));
					bracketIndices.push(words[j].indexOf("]", bracketIndices[1]+1));
					if(bracketIndices[0] == -1){
						declareVar(path, words[j], 1);
					}else if(bracketIndices[2] == -1){
						declareVar(path, words[j].slice(0, bracketIndices[0]), Number(words[j].slice(bracketIndices[0]+1, bracketIndices[1])));
					}else{
						throw new Error("array cannot be output in module "+module[0][0]+", line "+(i+module[0][2])+": \""+module[i]+"\"");
					}
				}
				break;
			case "internal":
				for(let j = 1; j < words.length; j++){
					let bracketIndices = [
						words[j].indexOf("["),
						words[j].indexOf("]"),
					];
					bracketIndices.push(words[j].indexOf("[", bracketIndices[0]+1));
					bracketIndices.push(words[j].indexOf("]", bracketIndices[1]+1));
					if(bracketIndices[0] == -1){
						declareVar(path, words[j], 1);
					}else if(bracketIndices[2] == -1){
						declareVar(path, words[j].slice(0, bracketIndices[0]), Number(words[j].slice(bracketIndices[0]+1, bracketIndices[1])));
					}else{
						declareArr(path, words[j].slice(0, bracketIndices[0]), Number(words[j].slice(bracketIndices[0]+1, bracketIndices[1])), Number(words[j].slice(bracketIndices[2]+1, bracketIndices[3])));
					}
				}
				break;
			case "comb":
				eqIndex = words.indexOf("=");
				newComb(path, words[1], words.slice(3, eqIndex), words.slice(eqIndex+1).join(" "));
				break;
			case "ff":
				eqIndex = words.indexOf("=");
				newFF(path, words[1], words.slice(3, eqIndex), words.slice(eqIndex+1).join(" "));
				break;
			case "arr":
				eqIndex = words.indexOf("=");
				let destination = words[1].split("[");
				destination[1] = destination[1].slice(0, -1);
				newArr(path, destination[0], destination[1], words.slice(3, eqIndex), words.slice(eqIndex+1).join(" "));
				break;
			default:
				let calledModule = getModule(module[i], modules, (i+module[0][2])+": \""+module[i]+"\"");
				runModule(path+"/"+words[1], calledModule, modules);
				let inlist = calledModule.find(_=>_.words && _.words()[0] == "in");
				let outlist = calledModule.find(_=>_.words && _.words()[0] == "out");
				if(inlist){
					inlist = inlist.words();
					i++;
					let inWords = module[i].words();
					// add a combinational statement 
					// comb varThere from varHere = varHere
					for(let j = 0; j < inWords.length; j++){
						let bracketIndex = inlist[j+1].indexOf("[");
						if(bracketIndex>-1) inlist[j+1] = inlist[j+1].slice(0, bracketIndex);
						newComb(path, words[1]+"/"+inlist[j+1], [inWords[j]], inWords[j]);
					}
				}
				if(outlist){
					outlist = outlist.words();
					i++;
					let outWords = module[i].words();						// comb varHere from varThere = varThere
					for(let j = 0; j < outWords.length; j++){
						let bracketIndex = outlist[j+1].indexOf("[");
						if(bracketIndex>-1) outlist[j+1] = outlist[j+1].slice(0, bracketIndex);
						newComb(path, outWords[j], [words[1]+"/"+outlist[j+1]], words[1]+"/"+outlist[j+1]);
					}
				}
				break;
		}
	}
}
function getModule(callStatement, modules, errorInfo){
	// takes a callarray and a list of modules, finds the module thats being called, then replaces all macro variables, then evaluates all macro expressions, then returns that
	let callArray = callStatement.words();
	let module = modules.find(_=>_[0][0] == callArray[0]);
	if(!module) throw new Error("could not find module "+callArray[0]+" on line "+errorInfo);
	for(let i = 0; i < module[0][1].length; i++){
		for(let j = 1; j < module.length; j++){
			module[j] = module[j].split(module[0][1][i]).join(callArray[i+2])
		}
	}
	for(let i = 1; i < module.length; i++){
		let depth = 0; // this keeps track of nested parentheses level
		let line_macros_replaced = "";
		let macroString = "";
		for(let j = 0; j < module[i].length; j++){
			if(module[i][j] == "$"){
				j++;
				if(module[i][j] == "("){
					depth = 1;
					macroString = "(";
				}else{
					throw new Error("unmatched macro in module "+callArray[1]+", line "+(i+module[0][2])+": \""+module[i]+"\"")
				}
			}else{
				if(depth > 0){ // if we are currently evaluating a macro expression
					macroString+=module[i][j];
					if(module[i][j] == "("){
						depth++;
					}else if(module[i][j] == ")"){
						depth--;
					}
					if(depth == 0){ // if we have just exited the macro expression
						line_macros_replaced += eval(macroString);
					}
				}else{
					line_macros_replaced += module[i][j];
				}
			}
		}
		if(depth > 0){
			throw new Error("unclosed macro expression in module "+callArray[1]+", line "+(i+module[0][2])+": \""+module[i]+"\"");
		}
		module[i] = line_macros_replaced;
	}
	return module;
}
function declareVar(path, name, size){
	let mask = (1<<size)-1;
	mask = mask==0?-1:mask;
	varSizes[path+"/"+name] = mask;
}
function newFF(path, toName, dependencies, func){
	func = newFunc(path, dependencies, func, true);
	ffs.push([
		path+"/"+toName,
		func
	]);
}
function newComb(path, toName, dependencies, func){
	func = newFunc(path, dependencies, func, false);
	let pathDependencies = dependencies.map(_=>path+"/"+_);
	combs.push([
		path+"/"+toName,
		pathDependencies,
		func
	]);
}
function newArr(path, toName, toIndex, dependencies, func){
	func = newFunc(path, dependencies, func, true);
	arrs.push([
		path+"/"+toName,
		path+"/"+toIndex,
		func
	]);
}
function newFunc(path, dependencies, func, prev){
	dependencies.sort((a, b)=>a.length-b.length);
	let pathDependencies = dependencies.map(_=>path+"/"+_);
	srcString = prev?"prevVars['":"vars['";
	let replacements = [];
	for(let i = 0; i < dependencies.length; i++){
		let dep = dependencies[i];
		for(let j = 0; j < func.length; j++){
			if(func.substring(j, j+dep.length) == dep){
				replacements[j] = [i, dep.length];
			}
		}
	}
	let old = func;
	func = "";
	for(let i = 0; i < old.length; i++){
		if(replacements[i]){
			func+=srcString;
			func+=pathDependencies[replacements[i][0]];
			func+="']";
			i+=replacements[i][1]-1;
		}else{
			func += old[i];
		}
	}
	return func
}
function declareArr(path, toName, size, len){
	let mask = (1<<size)-1;
	mask=mask==0?-1:mask;
	varSizes[path+"/"+toName] = [mask, len];
}
function sortCombs(){
  let dependsOn = ((a, b)=>{
	  return a[1].indexOf(b[0]) > -1
	});
	let sorted = [];
	while(combs.length){
  	let contender = combs[0];
  	let contenderIdx = 0;
  	let stack = [];
  	for(let i = 0; i < combs.length; i++){
  	  if(dependsOn(contender, combs[i])){
  	  	stack.push(contender[0]);
  	    contender = combs[i];
  	    contenderIdx = i;
  	    i = -1;
  	    if(stack.indexOf(contender[0])>-1){
  	    	throw new Error("circular dependency:\n"+stack.join("\n"))
  	    }
  	  }
  	}
  	sorted.push(contender);
  	combs.splice(contenderIdx, 1);
	}
	combs.push(...sorted);
}


String.prototype.words = function(){
	return this.split(/\s/).filter(_=>_.length);
}



function parse(hdl){
	// split by newline
	hdl = hdl.split("\n");
	// remove comments
	let hdl_no_comments = [];
	let multilined = false;
	for(let i = 0; i < hdl.length; i++){
		let line = hdl[i];
		let line_no_comments = "";
		for(let j = 0; j < line.length; j++){
			if(multilined){
				if(line[j] == "*" && line[j+1] == "/"){
					multilined = false;
					j++;
				}
			}else{
				if(line[j] == "/" && line[j+1] == "*"){
					multilined = true;
					j++;
				}else if(line[j] == "/" && line[j+1] == "/"){
					j = line.length
				}else{
					line_no_comments += line[j];
				}
			}
		}
		hdl_no_comments.push(line_no_comments);
	}
	let modules = [];
	let currentModule = [];
	let patterns = {
		module_declaration: /^\s*module\s+([a-zA-Z_][a-zA-Z_0-9]*)(?:\s+from((?:\s+\$[a-zA-Z_0-9]*)+))?\s*$/,
		endmodule: /^\s*endmodule\s*$/
	}
	for(let i = 0; i < hdl_no_comments.length; i++){
		if(patterns.module_declaration.test(hdl_no_comments[i])){
			currentModule = [[hdl_no_comments[i].words()[1], hdl_no_comments[i].words().slice(3)]];
			currentModule[0].push(i);
		}else if(patterns.endmodule.test(hdl_no_comments[i])){
			modules.push(currentModule);
			currentModule = [];
		}else{
			currentModule.push(hdl_no_comments[i])
		}
	}
	return modules;
};



waves = {};
CanvasRenderingContext2D.prototype.waveForm = function(waveData, oneBit, x, y, w, h){
	let dw = w/waveData.length;
	this.moveTo(x, y+h/2);
	for(let i = 0; i < waveData.length; i++){
		if(waveData[i] == undefined){
			// draw line in middle
			this.lineTo(x+dw*i, y+h/2);
			this.lineTo(x+dw*(i+1), y+h/2);
			continue;
		}
		if(oneBit){
			if(waveData[i]){
				// draw line at top
				this.lineTo(x+dw*(i+0.1), y+h*0.1);
				this.lineTo(x+dw*(i+0.9), y+h*0.1);
			}else{
				// draw line at bottom
				this.lineTo(x+dw*(i+0.1), y+h*0.9);
				this.lineTo(x+dw*(i+0.9), y+h*0.9);
			}
			continue;
		}
		if(waveData[i]==waveData[i-1]){ // this will be false if i == 0, since we already covered the case where waveData[i] == undefined
			// draw straight lines from prev
			this.moveTo(x+dw*i, y+h*0.1);
			this.lineTo(x+dw*(i+0.1), y+h*0.1);
			this.moveTo(x+dw*i, y+h*0.9);
			this.lineTo(x+dw*(i+0.1), y+h*0.9);
		}else{
			// draw crossed/tapered lines from prev
			this.moveTo(x+dw*(i+0.1), y+h*0.1);
			this.lineTo(x+dw*i, y+h/2);
			this.lineTo(x+dw*(i+0.1), y+h*0.9);
		}
		// draw lines on top and bottom
		this.moveTo(x+dw*(i+0.1), y+h*0.1);
		this.lineTo(x+dw*(i+0.9), y+h*0.1);
		this.moveTo(x+dw*(i+0.1), y+h*0.9);
		this.lineTo(x+dw*(i+0.9), y+h*0.9);
		if(waveData[i]==waveData[i+1]){ // this will be false if i points to the last value, since we already covered the case where waveData[i] == undefined
			// draw straight lines to next
			this.moveTo(x+dw*(i+1), y+h*0.1);
			this.lineTo(x+dw*(i+0.9), y+h*0.1);
			this.moveTo(x+dw*(i+1), y+h*0.9);
			this.lineTo(x+dw*(i+0.9), y+h*0.9);
		}else{
			// draw crossed/tapered lines to next
			this.moveTo(x+dw*(i+0.9), y+h*0.1);
			this.lineTo(x+dw*(i+1), y+h/2);
			this.lineTo(x+dw*(i+0.9), y+h*0.9);
		}
	}
};
CanvasRenderingContext2D.prototype.waveGuide = function(dataLength, x, y, w, h){
	this.moveTo(x, y);
	this.lineTo(x+w, y);
	this.lineTo(x+w, y+h);
	this.lineTo(x, y+h);
	this.lineTo(x, y);
	let dw = w/dataLength;
	for(let i = 1; i < dataLength; i++){
		this.moveTo(x+i*dw, y);
		this.lineTo(x+i*dw, y+h);
	}
};
CanvasRenderingContext2D.prototype.labelWave = function(waveData, waveMask, radix, padStart, x, y, w, h){
	let dw = w/waveData.length;
	this.textAlign = "center";
	this.textBaseline = "middle";
	padStart = padStart?Math.ceil(
		Math.log2(waveMask>>>0)/Math.log2(radix)
	):0;
	for(let i = 0; i < waveData.length; i++){
		if(waveData[i]==undefined){
			this.fillText("x", x+dw*(i+0.5), y+h*0.5);
			continue;
		}
		this.fillText(
			(
				(waveData[i]>>>0).toString(radix)+""
			).padStart(
				padStart, 0
			), x+dw*(i+0.5), y+h*0.5
		);
	}
}

function updateWaves(t){
	let varNames = Object.keys(varSizes);
	
	for(let i = 0; i < varNames.length; i++){
		if(!waves[varNames[i]]) waves[varNames[i]] = [];
		if(varSizes[varNames[i]].length)
		  waves[varNames[i]][t] = vars[varNames[i]].slice();
		else
		  waves[varNames[i]][t] = vars[varNames[i]];
	}
}
jshdl.updateWaves = updateWaves;

CanvasRenderingContext2D.prototype.showWaves = function(waveOptions, x, y, w, h){
	// waveOptions is of the form
	// [[name, radix, padstart], [name, radix, padstart], ...]
	let waveName;
	let dh = h/waveOptions.length;
	this.fillStyle = "#000000";
	this.fillRect(x, y, w, h);
	for(let i = 0; i < waveOptions.length; i++){
		waveName = waveOptions[i][0];
		this.strokeStyle = "#00ff00";
		this.setLineDash([]);
		this.beginPath();
		this.waveForm(waves[waveName], varSizes[waveName]==1, x, y+i*dh, w, dh);
		this.stroke();
		this.closePath();
		this.strokeStyle = "#ffff00";
		this.setLineDash([5]);
		this.beginPath();
		this.waveGuide(waves[waveName].length, x, y+i*dh, w, dh);
		this.stroke();
		this.closePath();
		this.fillStyle = "#ffffff";
		this.labelWave(waves[waveName], varSizes[waveName], waveOptions[i][1], waveOptions[i][2], x, y+i*dh, w, dh);
	}
}





function runFFs(){
	for(let i = 0; i < ffs.length; i++){
		vars[ffs[i][0]] = evaluate(ffs[i][1]) & varSizes[ffs[i][0]];
	}
}
function runArrs(){
	for(let i = 0; i < arrs.length; i++){
		if(vars[arrs[i][1]] >= varSizes[arrs[i][0]][1]){
			alert("Index out of bounds!\n"+arrs[i]);
			return;
		}
		vars[arrs[i][0]][vars[arrs[i][1]]] = evaluate(arrs[i][2]) & varSizes[arrs[i][0]][0];
	}
}
function runCombs(){
	
	for(let i = 0; i < combs.length; i++){
		vars[combs[i][0]] = evaluate(combs[i][2]) & varSizes[combs[i][0]];
	}
}
function evaluate(func){
	try{
		return eval(func)
	}catch(e){
		throw new Error(e+":\n\n"+func);
	}
}
function reset(){
	vars = {};
	let varNames = Object.keys(varSizes);
	/*
	for(let i = 0; i < ffs.length; i++){
		vars[ffs[i][0]] = 0;
	}
	for(let i = 0; i < arrs.length; i++){
		vars[arrs[i][0]] = new Array(varSizes[arrs[i][0]][1]);
	}*/
	for(let i = 0; i < varNames.length; i++){
	  if(varSizes[varNames[i]].length){
	    vars[varNames[i]] = new Array(varSizes[varNames[i]][1]);
	  }else{
	    vars[varNames[i]] = 0;
	  }
  }
	sortCombs();
	runCombs();
	updatePrevVars();
	for(let i = 0; i < varNames.length; i++){
		waves[varNames[i]] = [];
	}
}
jshdl.reset = reset;
function updatePrevVars(){
	for(let key of Object.keys(vars)){
		prevVars[key] = vars[key];
	}
}
function step(){
	runFFs();
	runArrs();
	runCombs();
	updatePrevVars();
}
jshdl.step = step;






function setVar(varName, value, startIndex){
  startIndex |= 0;
  if(value.length){
    if(value.length+startIndex > varSizes[varName][1]){
      throw new Error("given data goes outside range of set array");
    }
    for(let i = 0; i < value.length; i++){
      vars[varName][i+startIndex] = value[i] & varSizes[varName][0];
    }
  }else{
  	vars[varName] = value & varSizes[varName];
  }
	runCombs();
	updatePrevVars();
}
jshdl.setVar = setVar
function getVar(varName){
  if(vars[varName].length) return vars[varName].slice();
  return vars[varName];
}
jshdl.getVar = getVar;
function getVarHistory(varName){
	if(vars[varName].length) return waves[varName].map(_=>_.slice());
	return waves[varName].slice();
}
jshdl.getVarHistory = getVarHistory;
return jshdl;
})();