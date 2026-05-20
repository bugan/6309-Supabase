import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const BUCKET = 'veiculos'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Método não permitido' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const formData = await req.formData()

    // ── Campos do veículo ──────────────────────────────────────────────────
    const modelo = (formData.get('modelo') as string)?.trim()
    const marcaId = (formData.get('marca_id') as string) || null
    const novaMarca = (formData.get('nova_marca') as string)?.trim() || null
    const ano = formData.get('ano') ? Number(formData.get('ano')) : null
    const categoria = (formData.get('categoria') as string) || null
    const transmissao = (formData.get('transmissao') as string) || null
    const precoPorDia = formData.get('preco_por_dia') ? Number(formData.get('preco_por_dia')) : 0
    const placa = (formData.get('placa') as string)?.trim() || null
    const cor = (formData.get('cor') as string)?.trim() || null
    const capacidadePassageiros = formData.get('capacidade_passageiros')
      ? Number(formData.get('capacidade_passageiros'))
      : null
    const capacidadeMalas = formData.get('capacidade_malas')
      ? Number(formData.get('capacidade_malas'))
      : null
    const arCondicionado = formData.get('ar_condicionado') === 'true'
    const travaEletrica = formData.get('trava_eletrica') === 'true'
    const freioAbs = formData.get('freio_abs') === 'true'
    const direcaoHidraulica = formData.get('direcao_hidraulica') === 'true'
    const eletrico = formData.get('eletrico') === 'true'

    if (!modelo) {
      return new Response(JSON.stringify({ error: 'O campo modelo é obrigatório' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // ── Marca ──────────────────────────────────────────────────────────────
    let finalMarcaId = marcaId

    if (!finalMarcaId && novaMarca) {
      const { data: marca, error: marcaError } = await supabase
        .from('marcas')
        .insert({ nome: novaMarca, logo_url: null })
        .select('id')
        .single()

      if (marcaError) throw new Error(`Erro ao criar marca: ${marcaError.message}`)
      finalMarcaId = marca.id
    }

    if (!finalMarcaId) {
      return new Response(JSON.stringify({ error: 'Informe a marca do veículo' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // ── Inserir veículo ────────────────────────────────────────────────────
    const { data: veiculo, error: veiculoError } = await supabase
      .from('veiculos')
      .insert({
        modelo,
        marca_id: finalMarcaId,
        ano,
        categoria,
        transmissao,
        preco_por_dia: precoPorDia,
        placa,
        cor,
        capacidade_passageiros: capacidadePassageiros,
        capacidade_malas: capacidadeMalas,
        ar_condicionado: arCondicionado,
        trava_eletrica: travaEletrica,
        freio_abs: freioAbs,
        direcao_hidraulica: direcaoHidraulica,
        eletrico,
        disponivel: true,
      })
      .select('id')
      .single()

    if (veiculoError) throw new Error(`Erro ao cadastrar veículo: ${veiculoError.message}`)

    const veiculoId = veiculo.id

    // ── Upload de imagens ──────────────────────────────────────────────────
    const imagens = formData.getAll('imagens') as File[]

    for (let i = 0; i < imagens.length; i++) {
      const file = imagens[i]
      if (!file || file.size === 0) continue

      const ext = file.name.split('.').pop()?.toLowerCase() ?? 'jpg'
      const path = `${veiculoId}/${i + 1}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, {
          contentType: file.type,
          upsert: false,
        })

      if (uploadError) throw new Error(`Erro ao enviar imagem ${i + 1}: ${uploadError.message}`)

      const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(path)

      const { error: imgError } = await supabase.from('imagens_veiculo').insert({
        veiculo_id: veiculoId,
        url: urlData.publicUrl,
        ordem: i + 1,
      })

      if (imgError) throw new Error(`Erro ao salvar referência da imagem: ${imgError.message}`)
    }

    return new Response(JSON.stringify({ id: veiculoId }), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno no servidor'
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
