/* AXIS — leitor OMR calibrável para cartões de resposta */
(() => {
  "use strict";

  function pontoImagem(event, imagem) {
    const r = imagem.getBoundingClientRect();
    return {
      x: (event.clientX - r.left) / r.width,
      y: (event.clientY - r.top) / r.height
    };
  }

  function amostrar(img, pontos, opcoes = {}) {
    if (!img || !pontos || pontos.length !== 4) {
      throw new Error("Calibre a coluna indicando os quatro cantos da grade de respostas.");
    }
    const canvas = document.createElement("canvas");
    const largura = img.naturalWidth, altura = img.naturalHeight;
    canvas.width = largura; canvas.height = altura;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const dados = ctx.getImageData(0, 0, largura, altura).data;
    const questoes = opcoes.questoes || 20;
    const linhasColuna = opcoes.linhasColuna || questoes;
    const alternativas = opcoes.alternativas || 5;
    const raio = opcoes.raio || 0.012;
    const limiar = opcoes.limiar ?? 0.22;
    const resultados = [];

    function interpola(u, v) {
      const [tl, tr, bl, br] = pontos;
      return {
        x: (1-u)*(1-v)*tl.x + u*(1-v)*tr.x + (1-u)*v*bl.x + u*v*br.x,
        y: (1-u)*(1-v)*tl.y + u*(1-v)*tr.y + (1-u)*v*bl.y + u*v*br.y
      };
    }
    function densidade(p) {
      const cx = Math.round(p.x * (largura - 1));
      const cy = Math.round(p.y * (altura - 1));
      const rx = Math.max(2, Math.round(largura * raio));
      const ry = Math.max(2, Math.round(altura * raio));
      let soma = 0, n = 0;
      for (let y = Math.max(0, cy-ry); y <= Math.min(altura-1, cy+ry); y += 1) {
        for (let x = Math.max(0, cx-rx); x <= Math.min(largura-1, cx+rx); x += 1) {
          const i = (y*largura+x)*4;
          const lum = (dados[i]*0.299 + dados[i+1]*0.587 + dados[i+2]*0.114)/255;
          soma += 1-lum; n++;
        }
      }
      return n ? soma/n : 0;
    }

    for (let q=0; q<questoes; q++) {
      const valores = [];
      for (let a=0; a<alternativas; a++) {
        valores.push(densidade(interpola(
          alternativas === 1 ? 0 : a/(alternativas-1),
          linhasColuna === 1 ? 0 : q/(linhasColuna-1)
        )));
      }
      const ordenados = [...valores].sort((a,b)=>b-a);
      const maior = ordenados[0], segundo = ordenados[1] ?? 0;
      const marcadas = valores.map((v,i)=>({letra:"ABCDE"[i], intensidade:v}))
        .filter(x=>x.intensidade >= limiar && x.intensidade >= maior*0.72);
      let estado = "EM_BRANCO", resposta = null;
      if (marcadas.length === 1 && maior-segundo >= 0.045) {
        estado = "LIDA"; resposta = marcadas[0].letra;
      } else if (marcadas.length > 1 || (maior >= limiar && maior-segundo < 0.045)) {
        estado = "DUPLA_OU_DUVIDOSA";
      }
      resultados.push({questao:q+1,resposta,estado,intensidades:valores});
    }
    return resultados;
  }


  // Modelo da folha de Ciências Humanas enviada pelo professor:
  // 40 questões, duas colunas de 20, cinco alternativas por questão.
  // A calibração usa os quatro cantos da folha inteira.
  async function amostrarModelo40(img, cantos, opcoes = {}) {
    const total = Number(opcoes.questoes || 40);
    if (!img || !cantos || cantos.length !== 4) {
      throw new Error("Marque os quatro cantos da folha antes da leitura.");
    }
    if (!Number.isInteger(total) || total < 1 || total > 40) {
      throw new Error("Este modelo comporta de 1 a 40 questões.");
    }

    const canvas = document.createElement("canvas");
    const largura = img.naturalWidth, altura = img.naturalHeight;
    canvas.width = largura; canvas.height = altura;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const dados = ctx.getImageData(0, 0, largura, altura).data;
    const limiar = opcoes.limiar ?? 0.22;
    const raio = opcoes.raio ?? 0.012;
    // Coordenadas do modelo oficial convertidas para uma captura que contém
    // somente o gabarito (duas colunas de bolhas), sem exigir a folha inteira.
    // Limites normalizados da região de respostas na página original.
    const xInicioGabarito = 0.205, xFimGabarito = 0.740;
    const yInicioGabarito = 0.405, yFimGabarito = 0.920;
    const xsPagina = [
      0.2299, 0.2668, 0.3035, 0.3391, 0.3761,
      0.5679, 0.6045, 0.6419, 0.6784, 0.7144
    ];
    const xs = xsPagina.map(x => (x - xInicioGabarito) / (xFimGabarito - xInicioGabarito));
    const yInicial = (0.4253 - yInicioGabarito) / (yFimGabarito - yInicioGabarito);
    const passoY = 0.02498 / (yFimGabarito - yInicioGabarito);

    function mapa(u, v) {
      const [tl, tr, bl, br] = cantos;
      return {
        x: (1-u)*(1-v)*tl.x + u*(1-v)*tr.x + (1-u)*v*bl.x + u*v*br.x,
        y: (1-u)*(1-v)*tl.y + u*(1-v)*tr.y + (1-u)*v*bl.y + u*v*br.y
      };
    }
    function densidade(u, v) {
      const p = mapa(u, v);
      const cx = Math.round(p.x * (largura - 1));
      const cy = Math.round(p.y * (altura - 1));
      const rx = Math.max(2, Math.round(largura * raio));
      const ry = Math.max(2, Math.round(altura * raio));
      let soma = 0, n = 0;
      for (let y = Math.max(0, cy-ry); y <= Math.min(altura-1, cy+ry); y++) {
        for (let x = Math.max(0, cx-rx); x <= Math.min(largura-1, cx+rx); x++) {
          const i = (y*largura+x)*4;
          const lum = (dados[i]*0.299 + dados[i+1]*0.587 + dados[i+2]*0.114)/255;
          soma += 1-lum; n++;
        }
      }
      return n ? soma/n : 0;
    }

    const resultados = [];
    for (let q=0; q<total; q++) {
      const coluna = q < 20 ? 0 : 1;
      const linha = q % 20;
      const valores = [];
      for (let a=0; a<5; a++) valores.push(densidade(xs[coluna*5+a], yInicial + linha*passoY));
      const ordenados = [...valores].sort((a,b)=>b-a);
      const maior = ordenados[0], segundo = ordenados[1] ?? 0;
      const marcadas = valores.map((v,i)=>({letra:"ABCDE"[i],intensidade:v}))
        .filter(x=>x.intensidade>=limiar && x.intensidade>=maior*0.72);
      let estado="EM_BRANCO", resposta=null;
      if(marcadas.length===1 && maior-segundo>=0.045){estado="LIDA";resposta=marcadas[0].letra;}
      else if(marcadas.length>1 || (maior>=limiar && maior-segundo<0.045)){estado="DUPLA_OU_DUVIDOSA";}
      resultados.push({questao:q+1,resposta,estado,intensidades:valores});
      if (typeof opcoes.onProgress === "function") {
        opcoes.onProgress(q + 1, total);
        if ((q + 1) % 4 === 0 || q + 1 === total) {
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
      }
    }
    return resultados;
  }

  function corrigir(respostas, gabarito) {
    const chave = String(gabarito || "").toUpperCase().replace(/[^ABCDE]/g,"");
    if (!chave.length) throw new Error("Informe o gabarito antes de corrigir.");
    if (respostas.length !== chave.length) {
      throw new Error("A quantidade de questões lidas ("+respostas.length+") não corresponde ao gabarito ("+chave.length+").");
    }
    let acertos=0, emBranco=0, duvidosas=0;
    const itens = respostas.map((r,i)=>{
      if (r.estado==="EM_BRANCO") emBranco++;
      else if (r.estado!=="LIDA") duvidosas++;
      else if (r.resposta===chave[i]) acertos++;
      return {...r,correta:r.estado==="LIDA" && r.resposta===chave[i]};
    });
    return {total:chave.length,acertos,emBranco,duvidosas,itens};
  }

  window.AXISCardReader = { pontoImagem, amostrar, amostrarModelo40, corrigir };
})();